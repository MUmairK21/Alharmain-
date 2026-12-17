
from rest_framework.permissions import BasePermission
from apps.accounts.models import User


class IsShopOwner(BasePermission):
    message = "Only the shop owner can access this section."

    def has_permission(self, request, view):
        user = request.user

        return (
            isinstance(user, User)
            and user.is_active
            and user.role == "Owner"
        )
