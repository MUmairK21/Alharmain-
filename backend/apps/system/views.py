
from django.db import transaction

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from apps.accounts.models import User
from .models import Setting
from .serializers import (
    SettingsSerializer,
    StaffSerializer,
    CreateStaffSerializer,
    ChangePinSerializer,
)
from .permissions import IsShopOwner
from .authentication import CustomUserJWTAuthentication


class SettingsView(APIView):
    authentication_classes = [CustomUserJWTAuthentication]
    permission_classes = [IsShopOwner]

    def get(self, request):
        setting, _ = Setting.objects.get_or_create(shop=request.user.shop)
        serializer = SettingsSerializer(setting, context={"request": request})
        return Response(serializer.data)

    def patch(self, request):
        setting, _ = Setting.objects.get_or_create(shop=request.user.shop)
        serializer = SettingsSerializer(
            setting,
            data=request.data,
            partial=True,
            context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response({
            "message": "Settings updated successfully.",
            "settings": serializer.data
        })


class ChangePinView(APIView):
    authentication_classes = [CustomUserJWTAuthentication]
    permission_classes = [IsShopOwner]

    def post(self, request):
        serializer = ChangePinSerializer(
            data=request.data,
            context={"request": request}
        )
        serializer.is_valid(raise_exception=True)

        user = request.user
        user.set_pin(serializer.validated_data["new_pin"])
        user.save(update_fields=["pin_hash"])

        return Response({"message": "PIN changed successfully."})


class StaffListCreateView(APIView):
    authentication_classes = [CustomUserJWTAuthentication]
    permission_classes = [IsShopOwner]

    def get(self, request):
        staff = User.objects.filter(
            shop=request.user.shop,
            role="Staff"
        ).order_by("name")

        return Response(StaffSerializer(staff, many=True).data)

    def post(self, request):
        serializer = CreateStaffSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        if User.objects.filter(
            shop=request.user.shop,
            phone_number=data["phone_number"],
            role="Staff",
        ).exists():
            return Response(
                {"phone_number": "A staff account with this phone number already exists."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            staff = User(
                shop=request.user.shop,
                name=data["name"],
                phone_number=data["phone_number"],
                role="Staff",
            )

            staff.set_pin(data["pin"])
            recovery_code = staff.generate_recovery_code()
            staff.save()

        return Response({
            "message": "Staff member created successfully.",
            "staff": StaffSerializer(staff).data,
            "recovery_code": recovery_code,
        }, status=status.HTTP_201_CREATED)


class StaffDeleteView(APIView):
    authentication_classes = [CustomUserJWTAuthentication]
    permission_classes = [IsShopOwner]

    def delete(self, request, staff_id):
        try:
            staff = User.objects.get(
                id=staff_id,
                shop=request.user.shop,
                role="Staff"
            )
        except User.DoesNotExist:
            return Response(
                {"detail": "Staff member not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        staff.delete()

        return Response(
            {"message": "Staff member deleted successfully."},
            status=status.HTTP_200_OK
        )