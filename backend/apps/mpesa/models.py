from django.conf import settings
from django.db import models
from apps.billing.models import Invoice


class MpesaTransaction(models.Model):
    STATUS_CHOICES = (
        ('PENDING', 'Pending'),
        ('COMPLETED', 'Completed'),
        ('FAILED', 'Failed'),
    )
    TRANSACTION_TYPE_CHOICES = (
        ('STK_PUSH', 'STK Push'),
        ('C2B', 'C2B Paybill / Till'),
        ('SMS_VERIFIED', 'M-Pesa SMS Verification'),
    )
    RECONCILIATION_CHOICES = (
        ('MATCHED', 'Matched & Reconciled'),
        ('UNMATCHED', 'Unmatched'),
        ('PENDING_REVIEW', 'Pending Review'),
        ('DUPLICATE', 'Duplicate Receipt'),
    )

    invoice = models.ForeignKey(
        Invoice,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='mpesa_transactions'
    )
    phone_number = models.CharField(max_length=15, blank=True, default='')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    checkout_request_id = models.CharField(max_length=100, unique=True)
    merchant_request_id = models.CharField(max_length=100, blank=True)
    mpesa_receipt_number = models.CharField(max_length=50, blank=True, null=True)
    transaction_type = models.CharField(
        max_length=20,
        choices=TRANSACTION_TYPE_CHOICES,
        default='STK_PUSH'
    )
    reconciliation_status = models.CharField(
        max_length=20,
        choices=RECONCILIATION_CHOICES,
        default='PENDING_REVIEW'
    )
    account_reference = models.CharField(max_length=50, blank=True, default='')
    payer_name = models.CharField(max_length=150, blank=True, default='')
    raw_sms_text = models.TextField(blank=True, default='')
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='verified_mpesa_transactions'
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    result_desc = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.mpesa_receipt_number or self.checkout_request_id} | KES {self.amount} | {self.status}"
