from rest_framework import serializers
from .models import Invoice, Payment


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ['id', 'invoice', 'amount', 'payment_method', 'transaction_reference', 'paid_at']


class InvoiceSerializer(serializers.ModelSerializer):
    payments = PaymentSerializer(many=True, read_only=True)
    unit_number = serializers.ReadOnlyField(source='lease.unit.unit_number')
    unique_room_code = serializers.ReadOnlyField(source='lease.unit.unique_room_code')
    property_name = serializers.ReadOnlyField(source='lease.unit.property.name')
    property_location = serializers.ReadOnlyField(source='lease.unit.property.location')
    tenant_username = serializers.ReadOnlyField(source='lease.tenant.username')
    tenant_name = serializers.SerializerMethodField()
    balance = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = [
            'id', 'lease', 'property_name', 'property_location', 'unit_number',
            'unique_room_code', 'tenant_username', 'tenant_name',
            'billing_month', 'amount_due', 'amount_paid', 'balance',
            'due_date', 'status', 'payments', 'created_at'
        ]
        read_only_fields = ['amount_paid', 'status', 'created_at']

    def get_tenant_name(self, obj):
        return obj.lease.tenant.get_full_name() or obj.lease.tenant.username

    def get_balance(self, obj):
        return max(obj.amount_due - obj.amount_paid, 0)
