import builtins
import re
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Property(models.Model):
    landlord = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='properties'
    )
    managers = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        blank=True,
        related_name='managed_properties'
    )
    name = models.CharField(max_length=150)
    area = models.CharField(max_length=120, blank=True, default='')
    location = models.CharField(max_length=200)
    landmark = models.CharField(max_length=200, blank=True, default='')
    property_type = models.CharField(max_length=50, blank=True, default='Apartments')
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    description = models.TextField(blank=True, default='')
    paybill_or_till = models.CharField(max_length=20, blank=True)
    account_number = models.CharField(max_length=50, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.location})"


def _slug_token(value):
    cleaned = re.sub(r'[^A-Za-z0-9]+', '', str(value or '').upper())
    return cleaned


class Unit(models.Model):
    STATUS_CHOICES = (
        ('VACANT', 'Available'),
        ('BOOKED', 'Booked'),
        ('OCCUPIED', 'Occupied'),
        ('MAINTENANCE', 'Under Maintenance'),
    )
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name='units')
    unit_number = models.CharField(max_length=50)  # e.g., A1, B4
    unique_room_code = models.CharField(max_length=30, unique=True, blank=True, default='')
    room_name = models.CharField(max_length=100, blank=True, default='')
    room_type = models.CharField(max_length=50, blank=True, default='Bedsitter')
    floor = models.CharField(max_length=30, blank=True, default='')
    description = models.TextField(blank=True, default='')
    monthly_rent = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='VACANT')

    class Meta:
        unique_together = ('property', 'unit_number')
        ordering = ['property__name', 'unit_number']

    def generate_unique_room_code(self):
        words = [w for w in re.split(r'\s+', self.property.name.strip()) if w]
        prefix = ''.join(_slug_token(w)[:1] for w in words[:3]) or f"P{self.property_id}"
        unit_part = _slug_token(self.unit_number) or "RM"
        base = f"{prefix}-{unit_part}"[:24]
        candidate = base
        counter = 2
        while Unit.objects.exclude(pk=self.pk).filter(unique_room_code__iexact=candidate).exists():
            suffix = f"-{counter}"
            candidate = f"{base[:30 - len(suffix)]}{suffix}"
            counter += 1
        return candidate

    def save(self, *args, **kwargs):
        if self.unique_room_code:
            self.unique_room_code = re.sub(r'\s+', '-', self.unique_room_code.strip().upper())
        else:
            self.unique_room_code = self.generate_unique_room_code()
        super().save(*args, **kwargs)

    @builtins.property
    def is_available(self):
        return self.status == 'VACANT'

    @builtins.property
    def is_booked(self):
        return self.status in ('BOOKED', 'OCCUPIED')

    def __str__(self):
        return f"[{self.unique_room_code}] {self.property.name} - {self.unit_number}"


class Lease(models.Model):
    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name='leases')
    tenant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='leases'
    )
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    deposit_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.tenant} -> {self.unit}"


class RoomBooking(models.Model):
    STATUS_CHOICES = (
        ('PENDING', 'Pending Approval'),
        ('CONFIRMED', 'Confirmed'),
        ('CANCELLED', 'Cancelled'),
    )
    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name='bookings')
    tenant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='room_bookings'
    )
    move_in_date = models.DateField()
    notes = models.TextField(blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Booking {self.unit.unique_room_code} by {self.tenant.username} ({self.status})"


class RoomReview(models.Model):
    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name='reviews')
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='room_reviews'
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    title = models.CharField(max_length=120, blank=True, default='')
    comment = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Review {self.rating}/5 for {self.unit.unique_room_code} by {self.reviewer.username}"
