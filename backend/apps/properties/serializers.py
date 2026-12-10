from django.db.models import Avg
from rest_framework import serializers
from .models import Lease, Property, RoomBooking, RoomReview, Unit


class RoomReviewSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.SerializerMethodField()
    unique_room_code = serializers.ReadOnlyField(source='unit.unique_room_code')
    unit_number = serializers.ReadOnlyField(source='unit.unit_number')
    property_name = serializers.ReadOnlyField(source='unit.property.name')
    property_location = serializers.ReadOnlyField(source='unit.property.location')

    class Meta:
        model = RoomReview
        fields = [
            'id', 'unit', 'unique_room_code', 'unit_number', 'property_name',
            'property_location', 'reviewer', 'reviewer_name', 'rating',
            'title', 'comment', 'created_at',
        ]
        read_only_fields = ['reviewer', 'created_at']

    def get_reviewer_name(self, obj):
        return obj.reviewer.get_full_name() or obj.reviewer.username


class UnitSerializer(serializers.ModelSerializer):
    property_name = serializers.ReadOnlyField(source='property.name')
    property_area = serializers.ReadOnlyField(source='property.area')
    property_location = serializers.ReadOnlyField(source='property.location')
    property_landmark = serializers.ReadOnlyField(source='property.landmark')
    is_available = serializers.ReadOnlyField()
    is_booked = serializers.ReadOnlyField()
    active_tenant_name = serializers.SerializerMethodField()
    active_tenant_phone = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = Unit
        fields = [
            'id', 'property', 'property_name', 'property_area', 'property_location',
            'property_landmark', 'unit_number', 'unique_room_code', 'room_name',
            'room_type', 'floor', 'description', 'monthly_rent', 'status',
            'is_available', 'is_booked', 'active_tenant_name', 'active_tenant_phone',
            'average_rating', 'review_count',
        ]

    def validate_unique_room_code(self, value):
        if not value:
            return ''
        normalized = '-'.join(value.strip().upper().split())
        qs = Unit.objects.filter(unique_room_code__iexact=normalized)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"Unique room number '{normalized}' is already assigned to another room."
            )
        return normalized

    def get_active_tenant_name(self, obj):
        lease = obj.leases.filter(is_active=True).select_related('tenant').first()
        if not lease:
            return None
        return lease.tenant.get_full_name() or lease.tenant.username

    def get_active_tenant_phone(self, obj):
        lease = obj.leases.filter(is_active=True).select_related('tenant').first()
        if not lease:
            return None
        return lease.tenant.phone_number

    def get_average_rating(self, obj):
        avg = obj.reviews.aggregate(avg=Avg('rating'))['avg']
        return round(avg, 1) if avg is not None else None

    def get_review_count(self, obj):
        return obj.reviews.count()


class DirectoryUnitSerializer(serializers.ModelSerializer):
    """Public/tenant-safe room representation without tenant PII."""
    is_available = serializers.ReadOnlyField()
    is_booked = serializers.ReadOnlyField()
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = Unit
        fields = [
            'id', 'property', 'unit_number', 'unique_room_code', 'room_name',
            'room_type', 'floor', 'description', 'monthly_rent', 'status',
            'is_available', 'is_booked', 'average_rating', 'review_count',
        ]

    def get_average_rating(self, obj):
        avg = obj.reviews.aggregate(avg=Avg('rating'))['avg']
        return round(avg, 1) if avg is not None else None

    def get_review_count(self, obj):
        return obj.reviews.count()


class PropertySerializer(serializers.ModelSerializer):
    units = UnitSerializer(many=True, read_only=True)
    total_units = serializers.SerializerMethodField()
    available_units = serializers.SerializerMethodField()
    booked_units = serializers.SerializerMethodField()
    landlord_name = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            'id', 'landlord', 'landlord_name', 'name', 'area', 'location',
            'landmark', 'property_type', 'latitude', 'longitude', 'description',
            'paybill_or_till', 'account_number', 'total_units', 'available_units', 'booked_units',
            'units', 'created_at',
        ]
        read_only_fields = ['landlord', 'created_at']

    def get_total_units(self, obj):
        return obj.units.count()

    def get_available_units(self, obj):
        return obj.units.filter(status='VACANT').count()

    def get_booked_units(self, obj):
        return obj.units.filter(status__in=['BOOKED', 'OCCUPIED']).count()

    def get_landlord_name(self, obj):
        return obj.landlord.get_full_name() or obj.landlord.username


class AreaRentalDirectorySerializer(serializers.ModelSerializer):
    rooms = DirectoryUnitSerializer(source='units', many=True, read_only=True)
    total_units = serializers.IntegerField(read_only=True)
    available_units = serializers.IntegerField(read_only=True)
    booked_units = serializers.IntegerField(read_only=True)

    class Meta:
        model = Property
        fields = [
            'id', 'name', 'area', 'location', 'landmark', 'property_type',
            'latitude', 'longitude', 'description', 'paybill_or_till', 'account_number',
            'total_units', 'available_units', 'booked_units', 'rooms',
        ]


class ManagedRentalSerializer(serializers.ModelSerializer):
    total_units = serializers.IntegerField(read_only=True)
    available_units = serializers.IntegerField(read_only=True)
    occupied_units = serializers.IntegerField(read_only=True)

    class Meta:
        model = Property
        fields = ['id', 'name', 'location', 'total_units', 'available_units', 'occupied_units']


class LeaseSerializer(serializers.ModelSerializer):
    unit_number = serializers.ReadOnlyField(source='unit.unit_number')
    unique_room_code = serializers.ReadOnlyField(source='unit.unique_room_code')
    property_name = serializers.ReadOnlyField(source='unit.property.name')
    property_location = serializers.ReadOnlyField(source='unit.property.location')
    monthly_rent = serializers.ReadOnlyField(source='unit.monthly_rent')
    tenant_username = serializers.ReadOnlyField(source='tenant.username')
    tenant_name = serializers.SerializerMethodField()
    tenant_phone = serializers.ReadOnlyField(source='tenant.phone_number')

    class Meta:
        model = Lease
        fields = [
            'id', 'unit', 'unit_number', 'unique_room_code', 'property_name',
            'property_location', 'monthly_rent', 'tenant', 'tenant_username',
            'tenant_name', 'tenant_phone', 'start_date', 'end_date',
            'deposit_paid', 'is_active',
        ]

    def get_tenant_name(self, obj):
        return obj.tenant.get_full_name() or obj.tenant.username


class RoomBookingSerializer(serializers.ModelSerializer):
    unique_room_code = serializers.ReadOnlyField(source='unit.unique_room_code')
    unit_number = serializers.ReadOnlyField(source='unit.unit_number')
    monthly_rent = serializers.ReadOnlyField(source='unit.monthly_rent')
    property_name = serializers.ReadOnlyField(source='unit.property.name')
    property_location = serializers.ReadOnlyField(source='unit.property.location')
    tenant_username = serializers.ReadOnlyField(source='tenant.username')
    tenant_name = serializers.SerializerMethodField()
    tenant_phone = serializers.ReadOnlyField(source='tenant.phone_number')

    class Meta:
        model = RoomBooking
        fields = [
            'id', 'unit', 'unique_room_code', 'unit_number', 'monthly_rent',
            'property_name', 'property_location', 'tenant', 'tenant_username',
            'tenant_name', 'tenant_phone', 'move_in_date', 'notes', 'status',
            'created_at',
        ]
        read_only_fields = ['tenant', 'status', 'created_at']

    def get_tenant_name(self, obj):
        return obj.tenant.get_full_name() or obj.tenant.username
