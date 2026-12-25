from rest_framework.permissions import BasePermission

from accounts.models import User


class IsCustomer(BasePermission):
    message = 'An active customer account is required.'

    def has_permission(self, request, view):
        return (
            bool(request.user and request.user.is_authenticated)
            and request.user.is_active
            and request.user.role == User.Role.CUSTOMER
        )


class IsAdministrator(BasePermission):
    message = 'An active administrator account is required.'

    def has_permission(self, request, view):
        return (
            bool(request.user and request.user.is_authenticated)
            and request.user.is_active
            and request.user.role == User.Role.ADMIN
        )
