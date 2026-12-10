from django.db.models import Q
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.billing.models import Invoice
from apps.users.permissions import is_admin_user, is_management_user
from .services import SMSService
from .tasks import process_rent_reminders


class TriggerRemindersView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not is_management_user(request.user):
            raise PermissionDenied("Only admins, landlords, or managers can trigger SMS rent reminders.")
        invoice_id = request.data.get('invoice_id')
        if invoice_id:
            qs = Invoice.objects.select_related(
                'lease__tenant', 'lease__unit', 'lease__unit__property'
            ).filter(id=invoice_id)
            if not is_admin_user(request.user):
                qs = qs.filter(
                    Q(lease__unit__property__landlord=request.user)
                    | Q(lease__unit__property__managers=request.user)
                ).distinct()
            invoice = qs.first()
            if not invoice:
                raise PermissionDenied("Invoice not found.")
            balance = invoice.amount_due - invoice.amount_paid
            tenant = invoice.lease.tenant
            if tenant.phone_number and balance > 0:
                unit = invoice.lease.unit
                room_label = unit.unique_room_code or unit.unit_number
                message = (
                    f"Hello {tenant.username}, your rent balance of KES {balance:,.0f} "
                    f"for {unit.property.name} Room {room_label} is due "
                    f"on {invoice.due_date}. Please settle via M-Pesa."
                )
                SMSService().send_sms(tenant.phone_number, message)
                count = 1
            else:
                count = 0
        else:
            count = process_rent_reminders()
        return Response({"message": f"Processed {count} SMS reminder(s)."})
