from django.contrib import admin
from .models import Lease, Property, RoomBooking, RoomReview, Unit


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = ('name', 'area', 'location', 'property_type', 'landlord', 'paybill_or_till', 'account_number')
    search_fields = ('name', 'area', 'location', 'paybill_or_till', 'account_number')


@admin.register(Unit)
class UnitAdmin(admin.ModelAdmin):
    list_display = ('unique_room_code', 'unit_number', 'property', 'room_type', 'monthly_rent', 'status')
    list_filter = ('status', 'room_type', 'property')
    search_fields = ('unique_room_code', 'unit_number', 'property__name')


@admin.register(Lease)
class LeaseAdmin(admin.ModelAdmin):
    list_display = ('unit', 'tenant', 'start_date', 'end_date', 'is_active')
    list_filter = ('is_active',)


@admin.register(RoomBooking)
class RoomBookingAdmin(admin.ModelAdmin):
    list_display = ('unit', 'tenant', 'move_in_date', 'status', 'created_at')
    list_filter = ('status',)


@admin.register(RoomReview)
class RoomReviewAdmin(admin.ModelAdmin):
    list_display = ('unit', 'reviewer', 'rating', 'title', 'created_at')
    list_filter = ('rating',)
