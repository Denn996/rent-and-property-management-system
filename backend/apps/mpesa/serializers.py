from rest_framework import serializers
from .models import MpesaTransaction


class MpesaTransactionSerializer(serializers.ModelSerializer):
    invoice_number = serializers.ReadOnlyField(source='invoice.id')
    unit_number = serializers.ReadOnlyField(source='invoice.lease.unit.unit_number')
    unique_room_code = serializers.ReadOnlyField(source='invoice.lease.unit.unique_room_code')
    property_name = serializers.ReadOnlyField(source='invoice.lease.unit.property.name')
    tenant_name = serializers.SerializerMethodField()
    verified_by_username = serializers.ReadOnlyField(source='verified_by.username')

    class Meta:
        model = MpesaTransaction
        fields = [
            'id', 'invoice', 'invoice_number', 'unit_number', 'unique_room_code',
            'property_name', 'tenant_name', 'phone_number', 'amount',
            'checkout_request_id', 'mpesa_receipt_number', 'transaction_type',
            'reconciliation_status', 'account_reference', 'payer_name',
            'raw_sms_text', 'verified_by_username', 'verified_at',
            'status', 'result_desc', 'created_at',
        ]

    def get_tenant_name(self, obj):
        if not obj.invoice:
            return None
        tenant = obj.invoice.lease.tenant
        return tenant.get_full_name() or tenant.username
