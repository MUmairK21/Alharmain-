import os

from django.contrib.auth.hashers import check_password
from django.db import transaction
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Shop, User
from .serializers import (
    OwnerRegistrationSerializer,
    StaffRegistrationSerializer,
    LoginSerializer,
    ForgotPinSerializer,
)


class RegistrationStatusView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({"registered": Shop.objects.exists()}, status=status.HTTP_200_OK)


class OwnerRegistrationView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        if Shop.objects.exists() or User.objects.filter(role="Owner").exists():
            return Response(
                {"message": "A shop has already been registered on this installation."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        configured_hash = os.environ.get("ALHARMAIN_REGISTRATION_CODE_HASH", "").strip()
        if not configured_hash:
            return Response(
                {"message": "Shop registration is not configured. Please contact your software provider."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        registration_code = str(request.data.get("registration_code", "")).strip()
        if not registration_code or not check_password(registration_code, configured_hash):
            return Response(
                {"registration_code": ["Invalid registration secret code."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        registration_data = request.data.copy()
        registration_data.pop("registration_code", None)
        serializer = OwnerRegistrationSerializer(data=registration_data)

        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        # The installation is intended to contain one shop. Recheck inside the
        # transaction so a repeated request cannot create a second shop.
        with transaction.atomic():
            if Shop.objects.exists() or User.objects.filter(role="Owner").exists():
                return Response(
                    {"message": "A shop has already been registered on this installation."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            owner = serializer.save()
            refresh = RefreshToken.for_user(owner)
            refresh["role"] = owner.role
            refresh["shop_id"] = owner.shop_id

        return Response(
            {
                "message": "Shop registered successfully.",
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": {
                    "id": owner.id,
                    "name": owner.name,
                    "phone_number": owner.phone_number,
                    "role": owner.role,
                },
                "shop": {
                    "id": owner.shop.id,
                    "name": owner.shop.name,
                    "phone_number": owner.shop.phone_number,
                },
                "recovery_code": owner.recovery_code,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.validated_data["user"]
            refresh = RefreshToken.for_user(user)
            refresh["role"] = user.role
            refresh["shop_id"] = user.shop_id

            return Response(
                {
                    "message": "Login successful.",
                    "access": str(refresh.access_token),
                    "refresh": str(refresh),
                    "user": {
                        "id": user.id,
                        "name": user.name,
                        "phone_number": user.phone_number,
                        "role": user.role,
                    },
                    "shop": {"id": user.shop.id, "name": user.shop.name},
                },
                status=status.HTTP_200_OK,
            )

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class StaffRegistrationView(APIView):
    def post(self, request):
        serializer = StaffRegistrationSerializer(data=request.data)
        if serializer.is_valid():
            staff = serializer.save()
            return Response(
                {
                    "message": "Staff registered successfully.",
                    "staff": {
                        "id": staff.id,
                        "name": staff.name,
                        "phone_number": staff.phone_number,
                        "role": staff.role,
                        "shop_id": staff.shop.id,
                    },
                    "recovery_code": staff.recovery_code,
                },
                status=status.HTTP_201_CREATED,
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LoginUsersView(APIView):
    def get(self, request):
        users = User.objects.filter(is_active=True).order_by("role", "name").values(
            "id", "name", "role"
        )
        return Response(list(users), status=status.HTTP_200_OK)


class ForgotPinView(APIView):
    def post(self, request):
        serializer = ForgotPinSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        user = serializer.validated_data["user"]
        user.set_pin(serializer.validated_data["new_pin"])
        new_recovery_code = user.generate_recovery_code()
        user.save(update_fields=[
            "pin_hash",
            "recovery_code_hash",
            "recovery_failed_attempts",
            "recovery_locked_until",
            "failed_attempts",
            "locked_until",
        ])

        return Response(
            {
                "message": "PIN reset successfully. Save your new recovery code safely.",
                "recovery_code": new_recovery_code,
            },
            status=status.HTTP_200_OK,
        )
