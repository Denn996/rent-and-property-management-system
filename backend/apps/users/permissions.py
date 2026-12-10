from rest_framework import permissions


def is_admin_user(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_superuser or user.is_staff or getattr(user, 'role', None) == 'ADMIN')
    )


def is_management_user(user):
    return bool(
        user
        and user.is_authenticated
        and (
            is_admin_user(user)
            or getattr(user, 'role', None) in ('LANDLORD', 'MANAGER')
        )
    )


class IsManagementUser(permissions.BasePermission):
    """Allows access to Admins, Landlords, and Property Managers."""

    def has_permission(self, request, view):
        return is_management_user(request.user)
