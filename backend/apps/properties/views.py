from datetime import date
from django.db import transaction
from django.db.models import Count, Q
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.users.permissions import IsManagementUser, is_admin_user, is_management_user
from .models import Lease, Property, RoomBooking, RoomReview, Unit
from .serializers import (
    AreaRentalDirectorySerializer,
    LeaseSerializer,
    ManagedRentalSerializer,
    PropertySerializer,
    RoomBookingSerializer,
    RoomReviewSerializer,
    UnitSerializer,
)


def _managed_properties_queryset(user):
    if is_admin_user(user):
        return Property.objects.all()
    return Property.objects.filter(Q(landlord=user) | Q(managers=user)).distinct()


class ManagedRentalListView(generics.ListAPIView):
    serializer_class = ManagedRentalSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Property.objects.annotate(
            total_units=Count('units', distinct=True),
            available_units=Count(
                'units',
                filter=Q(units__status='VACANT'),
                distinct=True,
            ),
            occupied_units=Count(
                'units',
                filter=Q(units__status__in=['OCCUPIED', 'BOOKED']),
                distinct=True,
            ),
        ).order_by('name')


class AreaRentalDirectoryView(generics.ListAPIView):
    """Full area directory of rental houses, locations, and rooms (available vs booked)."""
    serializer_class = AreaRentalDirectorySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = Property.objects.prefetch_related('units', 'units__reviews').annotate(
            total_units=Count('units', distinct=True),
            available_units=Count(
                'units',
                filter=Q(units__status='VACANT'),
                distinct=True,
            ),
            booked_units=Count(
                'units',
                filter=Q(units__status__in=['BOOKED', 'OCCUPIED']),
                distinct=True,
            ),
        ).order_by('area', 'name')

        area = self.request.query_params.get('area')
        search = self.request.query_params.get('search')
        if area:
            qs = qs.filter(Q(area__icontains=area) | Q(location__icontains=area))
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(area__icontains=search)
                | Q(location__icontains=search)
                | Q(landmark__icontains=search)
                | Q(units__unique_room_code__icontains=search)
                | Q(units__unit_number__icontains=search)
            ).distinct()
        return qs


class PropertyViewSet(viewsets.ModelViewSet):
    serializer_class = PropertySerializer
    permission_classes = [IsManagementUser]

    def get_queryset(self):
        return _managed_properties_queryset(self.request.user).prefetch_related(
            'units', 'units__leases__tenant', 'units__reviews'
        ).order_by('-created_at')

    def perform_create(self, serializer):
        serializer.save(landlord=self.request.user)


class UnitViewSet(viewsets.ModelViewSet):
    serializer_class = UnitSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Unit.objects.select_related('property').prefetch_related('leases__tenant', 'reviews')
        if is_management_user(user):
            if not is_admin_user(user):
                qs = qs.filter(Q(property__landlord=user) | Q(property__managers=user)).distinct()
        room_code = self.request.query_params.get('room_code')
        property_id = self.request.query_params.get('property')
        status_param = self.request.query_params.get('status')
        if room_code:
            qs = qs.filter(unique_room_code__iexact=room_code.strip())
        if property_id:
            qs = qs.filter(property_id=property_id)
        if status_param:
            qs = qs.filter(status=status_param.upper())
        return qs

    def _ensure_can_manage(self, prop):
        user = self.request.user
        if not is_management_user(user):
            raise PermissionDenied("Only admins, landlords, or property managers can modify rooms.")
        if not is_admin_user(user) and prop.landlord_id != user.id and not prop.managers.filter(id=user.id).exists():
            raise PermissionDenied("You do not manage this rental house.")

    def perform_create(self, serializer):
        prop = serializer.validated_data['property']
        self._ensure_can_manage(prop)
        serializer.save()

    def perform_update(self, serializer):
        self._ensure_can_manage(serializer.instance.property)
        serializer.save()

    def perform_destroy(self, instance):
        self._ensure_can_manage(instance.property)
        instance.delete()


class LeaseViewSet(viewsets.ModelViewSet):
    serializer_class = LeaseSerializer
    permission_classes = [IsManagementUser]

    def get_queryset(self):
        user = self.request.user
        qs = Lease.objects.select_related('unit', 'unit__property', 'tenant').order_by('-id')
        if not is_admin_user(user):
            qs = qs.filter(Q(unit__property__landlord=user) | Q(unit__property__managers=user)).distinct()
        return qs

    @transaction.atomic
    def perform_create(self, serializer):
        unit = serializer.validated_data['unit']
        if not is_admin_user(self.request.user) and unit.property.landlord_id != self.request.user.id:
            raise PermissionDenied("You do not manage this unit.")
        lease = serializer.save()
        if lease.is_active:
            Lease.objects.filter(unit=unit, is_active=True).exclude(pk=lease.pk).update(is_active=False)
            unit.status = 'OCCUPIED'
            unit.save(update_fields=['status'])

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def vacate(self, request, pk=None):
        lease = self.get_object()
        lease.is_active = False
        lease.end_date = lease.end_date or date.today()
        lease.save(update_fields=['is_active', 'end_date'])
        if not Lease.objects.filter(unit=lease.unit, is_active=True).exists():
            lease.unit.status = 'VACANT'
            lease.unit.save(update_fields=['status'])
        return Response(self.get_serializer(lease).data)


class RoomBookingViewSet(viewsets.ModelViewSet):
    serializer_class = RoomBookingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = RoomBooking.objects.select_related('unit', 'unit__property', 'tenant')
        if is_admin_user(user):
            return qs
        if is_management_user(user):
            return qs.filter(Q(unit__property__landlord=user) | Q(unit__property__managers=user)).distinct()
        return qs.filter(tenant=user)

    @transaction.atomic
    def perform_create(self, serializer):
        unit = Unit.objects.select_for_update().get(pk=serializer.validated_data['unit'].pk)
        if unit.status != 'VACANT':
            raise ValidationError(
                f"Room {unit.unique_room_code} is currently {unit.get_status_display()} and cannot be booked."
            )
        booking = serializer.save(tenant=self.request.user, status='PENDING')
        unit.status = 'BOOKED'
        unit.save(update_fields=['status'])
        return booking

    @action(detail=True, methods=['post'], permission_classes=[IsManagementUser])
    @transaction.atomic
    def confirm(self, request, pk=None):
        booking = self.get_object()
        if booking.status != 'PENDING':
            raise ValidationError("Only pending bookings can be confirmed.")
        unit = booking.unit
        Lease.objects.filter(unit=unit, is_active=True).update(is_active=False)
        lease = Lease.objects.create(
            unit=unit,
            tenant=booking.tenant,
            start_date=booking.move_in_date,
            is_active=True,
        )
        booking.status = 'CONFIRMED'
        booking.save(update_fields=['status'])
        unit.status = 'OCCUPIED'
        unit.save(update_fields=['status'])
        return Response({
            'booking': self.get_serializer(booking).data,
            'lease_id': lease.id,
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def cancel(self, request, pk=None):
        booking = self.get_object()
        if booking.tenant_id != request.user.id and not is_management_user(request.user):
            raise PermissionDenied("You cannot cancel this booking.")
        if booking.status == 'CANCELLED':
            return Response(self.get_serializer(booking).data)
        booking.status = 'CANCELLED'
        booking.save(update_fields=['status'])
        unit = booking.unit
        if not Lease.objects.filter(unit=unit, is_active=True).exists() and not RoomBooking.objects.filter(unit=unit, status='PENDING').exists():
            unit.status = 'VACANT'
            unit.save(update_fields=['status'])
        return Response(self.get_serializer(booking).data)


class RoomReviewViewSet(viewsets.ModelViewSet):
    serializer_class = RoomReviewSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = RoomReview.objects.select_related('unit', 'unit__property', 'reviewer')
        unit_id = self.request.query_params.get('unit')
        room_code = self.request.query_params.get('room_code')
        if unit_id:
            qs = qs.filter(unit_id=unit_id)
        if room_code:
            qs = qs.filter(unit__unique_room_code__iexact=room_code.strip())
        return qs

    def perform_create(self, serializer):
        serializer.save(reviewer=self.request.user)
