
from django.db import transaction
from rest_framework import serializers

from .models import Shop, User


class OwnerRegistrationSerializer(serializers.Serializer):
    shop_name = serializers.CharField(max_length=150)
    shop_phone = serializers.CharField(max_length=20)
    owner_name = serializers.CharField(max_length=100)
    owner_phone = serializers.CharField(max_length=20)
    owner_pin = serializers.CharField(
        min_length=4,
        max_length=6,
        write_only=True,
        trim_whitespace=False
    )

    def validate_owner_pin(self, value):
        if not value.isdigit():
            raise serializers.ValidationError(
                "PIN must contain only numbers."
            )
        return value

    @transaction.atomic
    def create(self, validated_data):
        shop = Shop.objects.create(
            name=validated_data["shop_name"],
            phone_number=validated_data["shop_phone"]
        )

        owner = User(
            shop=shop,
            name=validated_data["owner_name"],
            phone_number=validated_data["owner_phone"],
            role="Owner"
        )

        owner.set_pin(validated_data["owner_pin"])

        recovery_code = owner.generate_recovery_code()
        owner.recovery_code = recovery_code

        owner.save()

        return owner


class StaffRegistrationSerializer(serializers.Serializer):
    owner_id = serializers.IntegerField(write_only=True)
    owner_pin = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    name = serializers.CharField(max_length=100)
    phone_number = serializers.CharField(max_length=20)
    pin = serializers.CharField(
        min_length=4,
        max_length=6,
        write_only=True,
        trim_whitespace=False
    )

    def validate(self, attrs):
        try:
            owner = User.objects.get(
                id=attrs["owner_id"],
                role="Owner",
                is_active=True
            )
        except User.DoesNotExist:
            raise serializers.ValidationError(
                {"owner_id": "Valid shop owner not found."}
            )

        if owner.is_locked():
            raise serializers.ValidationError(
                {"owner_pin": "Owner account is temporarily locked."}
            )

        if not owner.check_pin(attrs["owner_pin"]):
            owner.register_failed_attempt()
            raise serializers.ValidationError(
                {"owner_pin": "Incorrect owner PIN."}
            )

        if not attrs["pin"].isdigit():
            raise serializers.ValidationError(
                {"pin": "PIN must contain only numbers."}
            )

        owner.reset_attempts()
        attrs["owner"] = owner

        return attrs

    def create(self, validated_data):
        owner = validated_data["owner"]

        staff = User(
            shop=owner.shop,
            name=validated_data["name"],
            phone_number=validated_data["phone_number"],
            role="Staff"
        )

        staff.set_pin(validated_data["pin"])

        recovery_code = staff.generate_recovery_code()
        staff.recovery_code = recovery_code

        staff.save()

        return staff


class LoginSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()
    pin = serializers.CharField(
        min_length=4,
        max_length=6,
        write_only=True,
        trim_whitespace=False
    )

    def validate(self, attrs):
        try:
            user = User.objects.get(
                id=attrs["user_id"],
                is_active=True
            )
        except User.DoesNotExist:
            raise serializers.ValidationError(
                {"user_id": "User account not found."}
            )

        if user.is_locked():
            raise serializers.ValidationError(
                {"pin": "Account locked. Please try again after one minute."}
            )

        if not user.check_pin(attrs["pin"]):
            user.register_failed_attempt()
            raise serializers.ValidationError(
                {"pin": "Incorrect PIN."}
            )

        user.reset_attempts()
        attrs["user"] = user

        return attrs


class ForgotPinSerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=20)
    recovery_code = serializers.CharField(
        max_length=30,
        trim_whitespace=True
    )
    new_pin = serializers.CharField(
        min_length=4,
        max_length=6,
        write_only=True,
        trim_whitespace=False
    )

    def validate_new_pin(self, value):
        if not value.isdigit():
            raise serializers.ValidationError(
                "PIN must contain only numbers."
            )
        return value

    def validate(self, attrs):
        matches = User.objects.filter(
            phone_number=attrs["phone_number"],
            is_active=True
        )

        if matches.count() != 1:
            raise serializers.ValidationError({
                "phone_number": (
                    "Account could not be verified. "
                    "Check the phone number."
                )
            })

        user = matches.first()

        if user.is_recovery_locked():
            raise serializers.ValidationError({
                "recovery_code": (
                    "Recovery is temporarily locked. "
                    "Try again in five minutes."
                )
            })

        if not user.check_recovery_code(attrs["recovery_code"]):
            user.register_recovery_failure()
            raise serializers.ValidationError({
                "recovery_code": "Invalid recovery code."
            })

        attrs["user"] = user

        return attrs
