from datetime import date, timedelta
from apps.billing.models import Invoice
from .services import SMSService


def process_rent_reminders():
    today = date.today()
    upcoming_target = today + timedelta(days=3)
    sms_client = SMSService()
    sent_count = 0

    open_invoices = Invoice.objects.filter(
        status__in=['UNPAID', 'PARTIAL', 'OVERDUE']
    ).select_related('lease__tenant', 'lease__unit', 'lease__unit__property')

    for inv in open_invoices:
        tenant = inv.lease.tenant
        balance = inv.amount_due - inv.amount_paid
        if not tenant.phone_number or balance <= 0:
            continue

        unit_label = f"{inv.lease.unit.property.name} Unit {inv.lease.unit.unit_number}"
        message = None

        if inv.due_date == upcoming_target:
            message = (
                f"Hello {tenant.username}, friendly reminder: your rent of KES {balance:,.0f} "
                f"for {unit_label} is due on {inv.due_date}. Pay via M-Pesa on your portal."
            )
        elif inv.due_date == today:
            message = (
                f"Hello {tenant.username}, your rent of KES {balance:,.0f} for {unit_label} "
                f"is due today ({inv.due_date}). Please settle via M-Pesa to avoid late penalties."
            )
        elif inv.due_date < today:
            if inv.status != 'OVERDUE':
                inv.status = 'OVERDUE'
                inv.save(update_fields=['status'])
            message = (
                f"URGENT: Hello {tenant.username}, your rent balance of KES {balance:,.0f} "
                f"for {unit_label} was due on {inv.due_date} and is now OVERDUE."
            )

        if message:
            sms_client.send_sms(tenant.phone_number, message)
            sent_count += 1

    return sent_count
