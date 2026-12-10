from django.contrib.auth.models import AbstractUser
from django.db import models

class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Admin'
        LANDLORD = 'LANDLORD', 'Landlord'
        MANAGER = 'MANAGER', 'Property Manager'
        TENANT = 'TENANT', 'Tenant'

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.TENANT)
    phone_number = models.CharField(max_length=15, unique=True, help_text="Format: 2547XXXXXXXX")
    national_id = models.CharField(max_length=20, blank=True, null=True)

    @property
    def is_admin_role(self):
        return bool(self.is_superuser or self.is_staff or self.role == self.Role.ADMIN)

    @property
    def is_management_role(self):
        return bool(
            self.is_admin_role
            or self.role in (self.Role.LANDLORD, self.Role.MANAGER)
        )

    @property
    def effective_role(self):
        if self.is_admin_role:
            return self.Role.ADMIN
        return self.role

    def __str__(self):
        return f"{self.get_full_name() or self.username} ({self.effective_role})"
