from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.billing.models import Invoice, Payment
from apps.notifications.services import SMSService
from apps.properties.models import Lease, Unit
from apps.users.permissions import is_admin_user, is_management_user
from .models import MpesaTransaction
from .sms_parser import normalize_phone, parse_mpesa_sms


def _scoped_open_invoices(user=None):
    qs = Invoice.objects.select_related(
        'lease', 'lease__unit', 'lease__unit__property', 'lease__tenant'
    ).filter(status__in=['OVERDUE', 'PARTIAL', 'UNPAID'])

    if user is not None and is_management_user(user) and not is_admin_user(user):
        qs = qs.filter(
            Q(lease__unit__property__landlord=user)
            | Q(lease__unit__property__managers=user)
        ).distinct()
    return qs.order_by('due_date', 'id')


def find_matching_invoice(account_reference=None, phone_number=None, invoice_id=None, user=None):
    """
    Locate the best matching open tenant invoice using:
    1) Explicit invoice_id
    2) AccountReference matching a Unit's unique_room_code (or unambiguous unit_number)
    3) Payer mobile phone number matching the tenant on an active lease
    """
    base_qs = _scoped_open_invoices(user=user)

    if invoice_id:
        invoice = Invoice.objects.select_related(
            'lease', 'lease__unit', 'lease__unit__property', 'lease__tenant'
        ).filter(id=invoice_id).first()
        if invoice:
            return invoice, 'invoice_id'

    if account_reference:
        ref = str(account_reference).strip().upper()
        unit = Unit.objects.filter(unique_room_code__iexact=ref).first()
        if not unit:
            matching_units = Unit.objects.filter(unit_number__iexact=ref)
            if matching_units.count() == 1:
                unit = matching_units.first()
        if unit:
            invoice = base_qs.filter(lease__unit=unit, lease__is_active=True).first()
            if invoice:
                return invoice, 'room_code'
            any_invoice = Invoice.objects.select_related(
                'lease', 'lease__unit', 'lease__unit__property', 'lease__tenant'
            ).filter(lease__unit=unit).order_by('-billing_month', '-id').first()
            if any_invoice:
                return any_invoice, 'room_code'

    normalized_phone = normalize_phone(phone_number)
    if normalized_phone:
        invoice = base_qs.filter(
            lease__is_active=True,
            lease__tenant__phone_number=normalized_phone,
        ).first()
        if invoice:
            return invoice, 'phone_number'

    return None, None


def _send_receipt_sms_safely(invoice, amount_paid, receipt_number, fallback_phone=''):
    try:
        tenant = invoice.lease.tenant
        unit = invoice.lease.unit
        recipient_phone = tenant.phone_number or fallback_phone
        if not recipient_phone:
            return
        remaining_balance = max(invoice.amount_due - invoice.amount_paid, Decimal('0'))
        room_ref = unit.unique_room_code or unit.unit_number
        sms_message = (
            f"Confirmed! Rent payment of KES {amount_paid:,.0f} received for "
            f"{unit.property.name} Room {room_ref}. "
            f"M-Pesa Ref: {receipt_number}. Balance: KES {remaining_balance:,.0f}."
        )
        SMSService().send_sms(recipient_phone, sms_message)
    except Exception as sms_err:
        print(f"SMS Receipt skipped for {receipt_number}: {sms_err}")


@transaction.atomic
def apply_payment_to_invoice(invoice, amount, receipt_number, payment_method='MPESA'):
    receipt = str(receipt_number).strip().upper()
    existing_payment = Payment.objects.filter(transaction_reference__iexact=receipt).first()
    if existing_payment:
        return existing_payment, False

    payment = Payment.objects.create(
        invoice=invoice,
        amount=amount,
        payment_method=payment_method,
        transaction_reference=receipt,
    )
    invoice.amount_paid += Decimal(str(amount))
    invoice.update_status()
    return payment, True


@transaction.atomic
def reconcile_c2b_payload(payload):
    """Process a Daraja C2B confirmation callback and auto-match it to a tenant invoice."""
    trans_id = str(payload.get('TransID', '')).strip().upper()
    if not trans_id:
        return None, 'Missing TransID'

    existing_tx = MpesaTransaction.objects.select_for_update().filter(
        mpesa_receipt_number__iexact=trans_id
    ).first()
    if existing_tx and existing_tx.status == 'COMPLETED' and existing_tx.reconciliation_status == 'MATCHED':
        return existing_tx, 'Already reconciled'

    try:
        amount = Decimal(str(payload.get('TransAmount', '0')))
    except Exception:
        amount = Decimal('0')

    bill_ref = str(payload.get('BillRefNumber', '')).strip().upper()
    phone = normalize_phone(payload.get('MSISDN', ''))
    name_parts = [
        payload.get('FirstName', ''),
        payload.get('MiddleName', ''),
        payload.get('LastName', ''),
    ]
    payer_name = ' '.join(part.strip() for part in name_parts if part and str(part).strip())

    invoice, matched_by = find_matching_invoice(
        account_reference=bill_ref,
        phone_number=phone,
    )

    tx = existing_tx or MpesaTransaction(
        checkout_request_id=f"C2B-{trans_id}",
        transaction_type='C2B',
    )
    tx.phone_number = phone
    tx.amount = amount
    tx.mpesa_receipt_number = trans_id
    tx.account_reference = bill_ref
    tx.payer_name = payer_name
    tx.status = 'COMPLETED'

    if invoice and amount > 0:
        payment, created = apply_payment_to_invoice(invoice, amount, trans_id, payment_method='MPESA_C2B')
        tx.invoice = invoice
        tx.reconciliation_status = 'MATCHED'
        tx.verified_at = timezone.now()
        tx.result_desc = f"Auto-reconciled via Daraja C2B ({matched_by})"
        tx.save()
        if created:
            _send_receipt_sms_safely(invoice, amount, trans_id, fallback_phone=phone)
        return tx, f"Matched to Invoice #{invoice.id} ({invoice.lease.unit.unique_room_code})"

    tx.reconciliation_status = 'UNMATCHED'
    tx.result_desc = "C2B payment received; no open matching invoice found automatically."
    tx.save()
    return tx, "Saved as UNMATCHED for manual review"


@transaction.atomic
def verify_and_reconcile_sms(sms_text, acting_user, invoice_id=None, account_reference=None):
    """
    Parse an M-Pesa SMS message, check for duplicate receipts or existing Daraja records,
    and reconcile against the matching tenant invoice.
    """
    parsed = parse_mpesa_sms(sms_text)
    if not parsed.get('valid'):
        return {
            'status': 'INVALID',
            'message': parsed.get('error', 'Could not parse M-Pesa SMS.'),
            'parsed': parsed,
        }

    receipt_code = parsed['receipt_code']
    amount = parsed['amount']
    phone_number = parsed['phone_number']
    effective_ref = (account_reference or parsed['account_reference'] or '').strip().upper()
    payer_name = parsed['payer_name']

    # 1. Duplicate receipt protection
    existing_payment = Payment.objects.select_related(
        'invoice', 'invoice__lease__unit', 'invoice__lease__tenant'
    ).filter(transaction_reference__iexact=receipt_code).first()
    if existing_payment:
        inv = existing_payment.invoice
        return {
            'status': 'DUPLICATE',
            'message': (
                f"Receipt {receipt_code} was already verified and applied to "
                f"Invoice #{inv.id} (Room {inv.lease.unit.unique_room_code})."
            ),
            'receipt_code': receipt_code,
            'amount': str(amount),
            'invoice_id': inv.id,
        }

    is_manager = is_management_user(acting_user)
    existing_tx = MpesaTransaction.objects.select_for_update().filter(
        mpesa_receipt_number__iexact=receipt_code
    ).first()

    # 2. If tenant submitted SMS proof, verify against an existing COMPLETED Daraja record if present
    if not is_manager:
        target_invoice, matched_by = find_matching_invoice(
            account_reference=effective_ref,
            phone_number=phone_number or acting_user.phone_number,
            invoice_id=invoice_id,
        )
        if existing_tx and existing_tx.status == 'COMPLETED' and existing_tx.amount == amount and target_invoice:
            apply_payment_to_invoice(target_invoice, amount, receipt_code, payment_method='MPESA_SMS')
            existing_tx.invoice = target_invoice
            existing_tx.reconciliation_status = 'MATCHED'
            existing_tx.raw_sms_text = sms_text
            existing_tx.verified_by = acting_user
            existing_tx.verified_at = timezone.now()
            existing_tx.result_desc = f"Auto-verified tenant SMS against Daraja record ({matched_by})"
            existing_tx.save()
            return {
                'status': 'MATCHED',
                'message': f"Verified against Daraja! Invoice #{target_invoice.id} updated.",
                'receipt_code': receipt_code,
                'amount': str(amount),
                'invoice_id': target_invoice.id,
                'transaction_id': existing_tx.id,
            }

        tx = existing_tx or MpesaTransaction(
            checkout_request_id=f"SMS-{receipt_code}",
            transaction_type='SMS_VERIFIED',
        )
        tx.invoice = target_invoice
        tx.phone_number = phone_number or acting_user.phone_number
        tx.amount = amount
        tx.mpesa_receipt_number = receipt_code
        tx.account_reference = effective_ref
        tx.payer_name = payer_name or (acting_user.get_full_name() or acting_user.username)
        tx.raw_sms_text = sms_text
        tx.status = 'PENDING'
        tx.reconciliation_status = 'PENDING_REVIEW'
        tx.result_desc = "Submitted by tenant; awaiting landlord/manager verification."
        tx.save()
        return {
            'status': 'PENDING_REVIEW',
            'message': f"M-Pesa SMS {receipt_code} (KES {amount:,.0f}) submitted for verification.",
            'receipt_code': receipt_code,
            'amount': str(amount),
            'invoice_id': target_invoice.id if target_invoice else None,
            'transaction_id': tx.id,
        }

    # 3. Management user (Admin / Landlord / Manager) verifying SMS
    target_invoice, matched_by = find_matching_invoice(
        account_reference=effective_ref,
        phone_number=phone_number,
        invoice_id=invoice_id,
        user=acting_user,
    )

    tx = existing_tx or MpesaTransaction(
        checkout_request_id=f"SMS-{receipt_code}",
        transaction_type='SMS_VERIFIED',
    )
    tx.phone_number = phone_number
    tx.amount = amount
    tx.mpesa_receipt_number = receipt_code
    tx.account_reference = effective_ref
    tx.payer_name = payer_name
    tx.raw_sms_text = sms_text
    tx.status = 'COMPLETED'

    if target_invoice:
        apply_payment_to_invoice(target_invoice, amount, receipt_code, payment_method='MPESA_SMS')
        tx.invoice = target_invoice
        tx.reconciliation_status = 'MATCHED'
        tx.verified_by = acting_user
        tx.verified_at = timezone.now()
        tx.result_desc = f"Verified from M-Pesa SMS ({matched_by})"
        tx.save()
        _send_receipt_sms_safely(target_invoice, amount, receipt_code, fallback_phone=phone_number)
        return {
            'status': 'MATCHED',
            'message': (
                f"Verified {receipt_code} (KES {amount:,.0f}) and reconciled to "
                f"Invoice #{target_invoice.id} ({target_invoice.lease.unit.unique_room_code} - "
                f"{target_invoice.lease.tenant.get_full_name() or target_invoice.lease.tenant.username})."
            ),
            'receipt_code': receipt_code,
            'amount': str(amount),
            'matched_by': matched_by,
            'invoice_id': target_invoice.id,
            'room_code': target_invoice.lease.unit.unique_room_code,
            'transaction_id': tx.id,
        }

    tx.reconciliation_status = 'UNMATCHED'
    tx.result_desc = "SMS parsed successfully, but no open tenant invoice matched automatically."
    tx.save()
    return {
        'status': 'UNMATCHED',
        'message': (
            f"Parsed {receipt_code} (KES {amount:,.0f}), but no open invoice matched "
            f"automatically. Select an invoice in the Unmatched Queue to link it."
        ),
        'receipt_code': receipt_code,
        'amount': str(amount),
        'transaction_id': tx.id,
    }
