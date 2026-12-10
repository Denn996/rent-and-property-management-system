from datetime import date, timedelta
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.mpesa.models import MpesaTransaction
from apps.properties.models import Lease, Property, Unit
from apps.users.permissions import is_admin_user, is_management_user
from .models import Invoice, Payment
from .serializers import InvoiceSerializer, PaymentSerializer


def _scoped_properties(user):
    if is_admin_user(user):
        return Property.objects.all()
    return Property.objects.filter(Q(landlord=user) | Q(managers=user)).distinct()


def _scoped_invoices(user):
    qs = Invoice.objects.select_related(
        'lease', 'lease__unit', 'lease__unit__property', 'lease__tenant'
    ).prefetch_related('payments').order_by('-created_at')
    if is_admin_user(user):
        return qs
    if is_management_user(user):
        return qs.filter(
            Q(lease__unit__property__landlord=user)
            | Q(lease__unit__property__managers=user)
        ).distinct()
    return qs.filter(lease__tenant=user)


class InvoiceViewSet(viewsets.ModelViewSet):
    serializer_class = InvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return _scoped_invoices(self.request.user)

    @action(detail=False, methods=['post'], url_path='generate-monthly')
    def generate_monthly_invoices(self, request):
        if not is_management_user(request.user):
            raise PermissionDenied("Only admins, landlords, or managers can generate monthly invoices.")

        today = date.today()
        billing_month = today.replace(day=1)
        due_date = billing_month + timedelta(days=4)

        active_leases = Lease.objects.filter(is_active=True).select_related('unit', 'unit__property')
        if not is_admin_user(request.user):
            active_leases = active_leases.filter(
                Q(unit__property__landlord=request.user)
                | Q(unit__property__managers=request.user)
            ).distinct()

        created_count = 0
        for lease in active_leases:
            _, created = Invoice.objects.get_or_create(
                lease=lease,
                billing_month=billing_month,
                defaults={
                    'amount_due': lease.unit.monthly_rent,
                    'due_date': due_date,
                    'status': 'UNPAID',
                }
            )
            if created:
                created_count += 1

        return Response(
            {
                "created_count": created_count,
                "message": f"Generated {created_count} new invoice(s) for {billing_month.strftime('%B %Y')}.",
            },
            status=status.HTTP_201_CREATED
        )


class PaymentViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = PaymentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Payment.objects.select_related(
            'invoice', 'invoice__lease__unit', 'invoice__lease__unit__property'
        ).order_by('-paid_at')
        if is_admin_user(user):
            return qs
        if is_management_user(user):
            return qs.filter(
                Q(invoice__lease__unit__property__landlord=user)
                | Q(invoice__lease__unit__property__managers=user)
            ).distinct()
        return qs.filter(invoice__lease__tenant=user)


class LandlordSummaryView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_management_user(request.user):
            raise PermissionDenied("Only admins, landlords, or property managers can view this summary.")

        properties = _scoped_properties(request.user)
        units = Unit.objects.filter(property__in=properties)
        invoices = _scoped_invoices(request.user)

        now = timezone.localdate()
        payments_qs = Payment.objects.filter(
            invoice__lease__unit__property__in=properties,
            paid_at__year=now.year,
            paid_at__month=now.month,
        )
        rent_collected = payments_qs.aggregate(total=Sum('amount'))['total'] or 0
        pending = sum(
            max(invoice.amount_due - invoice.amount_paid, 0)
            for invoice in invoices
        )
        unmatched_mpesa_count = MpesaTransaction.objects.filter(
            reconciliation_status__in=['UNMATCHED', 'PENDING_REVIEW']
        ).filter(
            Q(invoice__isnull=True) | Q(invoice__lease__unit__property__in=properties)
        ).distinct().count()

        return Response({
            'total_properties': properties.count(),
            'total_rooms': units.count(),
            'available_rooms': units.filter(status='VACANT').count(),
            'booked_rooms': units.filter(status__in=['BOOKED', 'OCCUPIED']).count(),
            'rent_collected': rent_collected,
            'pending_balance': pending,
            'unmatched_mpesa_count': unmatched_mpesa_count,
        })


class LandlordLedgerView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_management_user(request.user):
            raise PermissionDenied("Only admins, landlords, or property managers can view the rent ledger.")

        invoices = _scoped_invoices(request.user).order_by('-billing_month', '-id')
        ledger = []
        for invoice in invoices:
            latest_receipt = invoice.payments.order_by('-paid_at').first()
            unit = invoice.lease.unit
            ledger.append({
                'id': invoice.id,
                'tenant_name': invoice.lease.tenant.get_full_name() or invoice.lease.tenant.username,
                'tenant_phone': invoice.lease.tenant.phone_number,
                'unit_number': unit.unit_number,
                'unique_room_code': unit.unique_room_code,
                'property_name': unit.property.name,
                'property_location': unit.property.location,
                'billing_month': invoice.billing_month.strftime('%B %Y'),
                'amount_due': invoice.amount_due,
                'amount_paid': invoice.amount_paid,
                'balance': max(invoice.amount_due - invoice.amount_paid, 0),
                'status': invoice.status,
                'latest_mpesa_receipt': latest_receipt.transaction_reference if latest_receipt else None,
            })
        return Response(ledger)


class TenantInvoicesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'TENANT' or is_management_user(request.user):
            raise PermissionDenied("Only tenants can view tenant invoices.")
        invoices = Invoice.objects.filter(
            lease__tenant=request.user
        ).select_related('lease', 'lease__unit', 'lease__unit__property').order_by('-billing_month')
        data = [{
            'id': invoice.id,
            'invoice_number': invoice.id,
            'billing_month': invoice.billing_month.strftime('%B %Y'),
            'due_date': invoice.due_date,
            'property_name': invoice.lease.unit.property.name,
            'property_location': invoice.lease.unit.property.location,
            'paybill_or_till': invoice.lease.unit.property.paybill_or_till,
            'account_number': invoice.lease.unit.property.account_number,
            'unit_number': invoice.lease.unit.unit_number,
            'unique_room_code': invoice.lease.unit.unique_room_code,
            'base_rent': invoice.lease.unit.monthly_rent,
            'water_bill': 0,
            'service_charge': 0,
            'amount_due': invoice.amount_due,
            'amount_paid': invoice.amount_paid,
            'balance': max(invoice.amount_due - invoice.amount_paid, 0),
            'status': invoice.status,
            'tenant_phone': request.user.phone_number,
        } for invoice in invoices]
        return Response(data)


class TenantTransactionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role != 'TENANT' or is_management_user(request.user):
            raise PermissionDenied("Only tenants can view tenant transactions.")
        transactions = MpesaTransaction.objects.filter(
            status='COMPLETED',
            invoice__lease__tenant=request.user,
        ).select_related('invoice', 'invoice__lease__unit').order_by('-created_at')
        data = [{
            'id': tx.id,
            'mpesa_receipt_number': tx.mpesa_receipt_number,
            'transaction_type': tx.transaction_type,
            'transaction_date': tx.created_at,
            'phone_number': tx.phone_number,
            'invoice_number': tx.invoice.id if tx.invoice else None,
            'unique_room_code': tx.invoice.lease.unit.unique_room_code if tx.invoice else tx.account_reference,
            'amount': tx.amount,
        } for tx in transactions]
        return Response(data)
