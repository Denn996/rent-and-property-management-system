import uuid
from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.billing.models import Invoice
from apps.notifications.services import SMSService  # <-- Added landlord SMS alert
from apps.users.permissions import IsManagementUser, is_admin_user, is_management_user
from .models import MpesaTransaction
from .reconciliation import (
    _send_receipt_sms_safely,
    apply_payment_to_invoice,
    reconcile_c2b_payload,
    verify_and_reconcile_sms,
)
from .serializers import MpesaTransactionSerializer
from .services import DarajaClient
from .sms_parser import normalize_phone, split_bulk_mpesa_sms


def _notify_landlord_sms_safely(invoice, amount_paid, receipt_number):
    """Send an SMS payment alert to the property's landlord without breaking webhook responses."""
    try:
        lease = getattr(invoice, 'lease', None)
        unit = getattr(lease, 'unit', None)
        prop = getattr(unit, 'property', None)
        landlord = getattr(prop, 'landlord', None)
        tenant = getattr(lease, 'tenant', None)

        landlord_phone = getattr(landlord, 'phone_number', None)
        if not landlord_phone:
            return

        room_label = getattr(unit, 'unique_room_code', None) or getattr(unit, 'unit_number', 'Unit')
        tenant_name = getattr(tenant, 'username', 'Tenant')
        message = (
            f"Rent Alert: {tenant_name} paid KES {amount_paid:,.2f} "
            f"for {room_label} (M-Pesa Receipt: {receipt_number})."
        )
        SMSService().send_sms(landlord_phone, message)
    except Exception as exc:
        print("Landlord SMS alert failed:", exc)


class InitiateSTKPushView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        phone_number = request.data.get('phone_number')
        amount = request.data.get('amount')
        invoice_id = request.data.get('invoice_id')
        account_reference = request.data.get('account_reference', 'RENT')

        if not phone_number or not amount:
            return Response(
                {"error": "phone_number and amount are required."},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            requested_amount = Decimal(str(amount))
        except Exception:
            return Response(
                {"error": "Amount must be a valid number."},
                status=status.HTTP_400_BAD_REQUEST
            )
        if requested_amount <= 0:
            return Response(
                {"error": "Amount must be greater than zero."},
                status=status.HTTP_400_BAD_REQUEST
            )

        invoice = None
        if invoice_id:
            invoice = Invoice.objects.select_related(
                'lease', 'lease__unit', 'lease__tenant'
            ).filter(id=invoice_id).first()
            if not invoice:
                return Response({"error": "Invoice not found."}, status=status.HTTP_404_NOT_FOUND)
            if not is_management_user(request.user) and invoice.lease.tenant_id != request.user.id:
                return Response({"error": "You cannot pay this invoice."}, status=status.HTTP_403_FORBIDDEN)
            balance = max(invoice.amount_due - invoice.amount_paid, Decimal('0'))
            if requested_amount > balance:
                return Response(
                    {"error": "Amount must be greater than zero and not exceed the invoice balance."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            account_reference = invoice.lease.unit.unique_room_code or invoice.lease.unit.unit_number

        try:
            client = DarajaClient()
            daraja_response = client.trigger_stk_push(
                phone_number=phone_number,
                amount=amount,
                account_reference=account_reference
            )

            if daraja_response.get('ResponseCode') == '0':
                MpesaTransaction.objects.create(
                    invoice=invoice,
                    phone_number=normalize_phone(phone_number),
                    amount=requested_amount,
                    checkout_request_id=daraja_response.get('CheckoutRequestID'),
                    merchant_request_id=daraja_response.get('MerchantRequestID', ''),
                    transaction_type='STK_PUSH',
                    reconciliation_status='PENDING_REVIEW',
                    account_reference=str(account_reference).upper(),
                    status='PENDING'
                )

            return Response(daraja_response, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_502_BAD_GATEWAY)


class DarajaCallbackView(APIView):
    permission_classes = [AllowAny]  # Must remain AllowAny so Safaricom's servers can post callbacks

    @transaction.atomic
    def post(self, request):
        stk_callback = request.data.get('Body', {}).get('stkCallback', {})
        result_code = stk_callback.get('ResultCode')
        checkout_request_id = stk_callback.get('CheckoutRequestID')
        result_desc = stk_callback.get('ResultDesc', '')

        tx = MpesaTransaction.objects.select_for_update().select_related(
            'invoice',
            'invoice__lease',
            'invoice__lease__tenant',
            'invoice__lease__unit',
            'invoice__lease__unit__property',
            'invoice__lease__unit__property__landlord',
        ).filter(checkout_request_id=checkout_request_id).first()

        if not tx:
            return Response({"ResultCode": 0, "ResultDesc": "Accepted"}, status=status.HTTP_200_OK)

        if result_code == 0 and tx.status != 'COMPLETED':
            metadata = stk_callback.get('CallbackMetadata', {}).get('Item', [])
            details = {item['Name']: item.get('Value') for item in metadata}
            receipt_number = details.get('MpesaReceiptNumber')
            amount_paid = Decimal(str(details.get('Amount', tx.amount)))

            tx.status = 'COMPLETED'
            tx.mpesa_receipt_number = receipt_number
            tx.result_desc = result_desc
            tx.verified_at = timezone.now()

            if tx.invoice and receipt_number:
                _, created = apply_payment_to_invoice(
                    tx.invoice, amount_paid, receipt_number, payment_method='MPESA'
                )
                tx.reconciliation_status = 'MATCHED'
                tx.save()
                if created:
                    _send_receipt_sms_safely(tx.invoice, amount_paid, receipt_number, tx.phone_number)
                    _notify_landlord_sms_safely(tx.invoice, amount_paid, receipt_number)  # <-- Added landlord SMS alert
            else:
                tx.reconciliation_status = 'UNMATCHED'
                tx.save()
        else:
            tx.status = 'FAILED'
            tx.result_desc = result_desc
            tx.save()

        return Response({"ResultCode": 0, "ResultDesc": "Accepted"}, status=status.HTTP_200_OK)


class TransactionStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, checkout_request_id):
        tx = MpesaTransaction.objects.filter(checkout_request_id=checkout_request_id).first()
        if not tx:
            return Response({"error": "Transaction not found."}, status=status.HTTP_404_NOT_FOUND)
        if tx.invoice and tx.invoice.lease.tenant_id != request.user.id and not is_management_user(request.user):
            return Response({"error": "Transaction not found."}, status=status.HTTP_404_NOT_FOUND)
        result_code = 0 if tx.status == 'COMPLETED' else (1 if tx.status == 'FAILED' else None)
        return Response({
            "checkout_request_id": tx.checkout_request_id,
            "status": tx.status,
            "reconciliation_status": tx.reconciliation_status,
            "mpesa_receipt_number": tx.mpesa_receipt_number,
            "result_desc": tx.result_desc,
            "result_code": result_code,
        }, status=status.HTTP_200_OK)


class RegisterC2BUrlsView(APIView):
    permission_classes = [IsManagementUser]

    def post(self, request):
        validation_url = request.data.get('validation_url')
        confirmation_url = request.data.get('confirmation_url')
        if not validation_url or not confirmation_url:
            return Response(
                {"error": "validation_url and confirmation_url are required."},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            client = DarajaClient()
            if not client.has_credentials():
                return Response(
                    {"error": "Configure MPESA_CONSUMER_KEY and MPESA_CONSUMER_SECRET in backend/.env first."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            res = client.register_c2b_urls(validation_url, confirmation_url)
            return Response(res, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_502_BAD_GATEWAY)


class DarajaC2BValidationView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        return Response({"ResultCode": 0, "ResultDesc": "Accepted"}, status=status.HTTP_200_OK)


class DarajaC2BConfirmationView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        tx, message = reconcile_c2b_payload(request.data)
        if tx and tx.invoice and tx.mpesa_receipt_number:
            _notify_landlord_sms_safely(tx.invoice, tx.amount, tx.mpesa_receipt_number)  # <-- Added landlord SMS alert
        return Response({
            "ResultCode": 0,
            "ResultDesc": "Accepted",
            "reconciliation": message,
            "transaction_id": tx.id if tx else None,
        }, status=status.HTTP_200_OK)


class SimulateC2BPaymentView(APIView):
    """
    Simulate a Daraja C2B Paybill payment (or run local sandbox confirmation if live Daraja keys are unset)
    so landlords/admins can verify automatic room-code reconciliation end-to-end.
    """
    permission_classes = [IsManagementUser]

    def post(self, request):
        phone_number = request.data.get('phone_number')
        amount = request.data.get('amount')
        bill_ref_number = request.data.get('bill_ref_number', '')
        use_live_daraja = bool(request.data.get('use_live_daraja', False))

        if not phone_number or not amount or not bill_ref_number:
            return Response(
                {"error": "phone_number, amount, and bill_ref_number (room code) are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if use_live_daraja:
            client = DarajaClient()
            if not client.has_credentials():
                return Response(
                    {"error": "Daraja consumer key/secret not configured in backend/.env."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            try:
                res = client.simulate_c2b(phone_number, amount, bill_ref_number)
                return Response(res, status=status.HTTP_200_OK)
            except Exception as e:
                return Response({"error": str(e)}, status=status.HTTP_502_BAD_GATEWAY)

        receipt = f"SIM{uuid.uuid4().hex[:7].upper()}"
        payload = {
            "TransID": receipt,
            "TransAmount": str(amount),
            "BillRefNumber": str(bill_ref_number).strip().upper(),
            "MSISDN": normalize_phone(phone_number),
            "FirstName": "Sandbox",
            "LastName": "Tenant",
        }
        tx, message = reconcile_c2b_payload(payload)
        if tx and tx.invoice:
            _notify_landlord_sms_safely(tx.invoice, tx.amount, receipt)  # <-- Added landlord SMS alert
        return Response({
            "message": message,
            "transaction": MpesaTransactionSerializer(tx).data if tx else None,
        }, status=status.HTTP_201_CREATED)


class VerifyMpesaSMSView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        sms_text = request.data.get('sms_text', '')
        invoice_id = request.data.get('invoice_id')
        account_reference = request.data.get('account_reference')
        if not sms_text or not str(sms_text).strip():
            return Response({"error": "sms_text is required."}, status=status.HTTP_400_BAD_REQUEST)

        result = verify_and_reconcile_sms(
            sms_text=sms_text,
            acting_user=request.user,
            invoice_id=invoice_id,
            account_reference=account_reference,
        )
        http_status = status.HTTP_400_BAD_REQUEST if result['status'] == 'INVALID' else status.HTTP_200_OK
        return Response(result, status=http_status)


class BulkVerifyMpesaSMSView(APIView):
    permission_classes = [IsManagementUser]

    def post(self, request):
        bulk_text = request.data.get('bulk_text', '')
        messages = split_bulk_mpesa_sms(bulk_text)
        if not messages:
            return Response({"error": "Paste at least one M-Pesa SMS message."}, status=status.HTTP_400_BAD_REQUEST)

        results = [
            verify_and_reconcile_sms(sms_text=msg, acting_user=request.user)
            for msg in messages
        ]
        summary = {
            'total': len(results),
            'matched': sum(1 for r in results if r['status'] == 'MATCHED'),
            'duplicate': sum(1 for r in results if r['status'] == 'DUPLICATE'),
            'unmatched': sum(1 for r in results if r['status'] == 'UNMATCHED'),
            'invalid': sum(1 for r in results if r['status'] == 'INVALID'),
        }
        return Response({'summary': summary, 'results': results}, status=status.HTTP_200_OK)


class MpesaTransactionListView(generics.ListAPIView):
    serializer_class = MpesaTransactionSerializer
    permission_classes = [IsManagementUser]

    def get_queryset(self):
        user = self.request.user
        qs = MpesaTransaction.objects.select_related(
            'invoice', 'invoice__lease__unit', 'invoice__lease__unit__property',
            'invoice__lease__tenant', 'verified_by'
        )
        if not is_admin_user(user):
            qs = qs.filter(
                Q(invoice__lease__unit__property__landlord=user)
                | Q(invoice__lease__unit__property__managers=user)
                | Q(invoice__isnull=True)
            ).distinct()
        recon_status = self.request.query_params.get('reconciliation_status')
        if recon_status:
            qs = qs.filter(reconciliation_status=recon_status.upper())
        return qs


class ReconcileTransactionView(APIView):
    permission_classes = [IsManagementUser]

    @transaction.atomic
    def post(self, request, pk):
        tx = MpesaTransaction.objects.select_for_update().filter(pk=pk).first()
        if not tx:
            return Response({"error": "M-Pesa transaction not found."}, status=status.HTTP_404_NOT_FOUND)

        invoice_id = request.data.get('invoice_id')
        if not invoice_id:
            return Response({"error": "invoice_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        invoice = Invoice.objects.select_related(
            'lease', 'lease__unit', 'lease__unit__property', 'lease__tenant',
            'lease__unit__property__landlord',
        ).filter(id=invoice_id).first()
        if not invoice:
            return Response({"error": "Invoice not found."}, status=status.HTTP_404_NOT_FOUND)

        if not is_admin_user(request.user):
            prop = invoice.lease.unit.property
            if prop.landlord_id != request.user.id and not prop.managers.filter(id=request.user.id).exists():
                return Response({"error": "You do not manage this invoice."}, status=status.HTTP_403_FORBIDDEN)

        receipt = tx.mpesa_receipt_number or tx.checkout_request_id
        _, created = apply_payment_to_invoice(invoice, tx.amount, receipt, payment_method='MPESA')
        tx.invoice = invoice
        tx.status = 'COMPLETED'
        tx.reconciliation_status = 'MATCHED'
        tx.verified_by = request.user
        tx.verified_at = timezone.now()
        tx.result_desc = f"Manually matched to Invoice #{invoice.id} by {request.user.username}"
        tx.save()

        if created:
            _send_receipt_sms_safely(invoice, tx.amount, receipt, tx.phone_number)
            _notify_landlord_sms_safely(invoice, tx.amount, receipt)  # <-- Added landlord SMS alert

        return Response({
            "message": f"Reconciled {receipt} (KES {tx.amount:,.0f}) to Invoice #{invoice.id}.",
            "transaction": MpesaTransactionSerializer(tx).data,
        }, status=status.HTTP_200_OK)
