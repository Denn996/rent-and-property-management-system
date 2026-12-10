from django.contrib import admin
from .models import MpesaTransaction


@admin.register(MpesaTransaction)
class MpesaTransactionAdmin(admin.ModelAdmin):
    list_display = (
        'mpesa_receipt_number', 'transaction_type', 'reconciliation_status',
        'amount', 'phone_number', 'account_reference', 'status', 'created_at'
    )
    list_filter = ('status', 'transaction_type', 'reconciliation_status')
    search_fields = ('mpesa_receipt_number', 'phone_number', 'account_reference', 'checkout_request_id')
