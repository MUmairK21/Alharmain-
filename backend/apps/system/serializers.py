
from rest_framework import serializers

from .models import Setting
from apps.accounts.models import User


class SettingsSerializer(serializers.Serializer):
    shop_name = serializers.CharField(max_length=150, required=False)
    shop_phone = serializers.CharField(max_length=20, required=False)
    owner_name = serializers.CharField(max_length=100, required=False)
    owner_phone = serializers.CharField(max_length=20, required=False)

    address = serializers.CharField(required=False, allow_blank=True)
    receipt_footer = serializers.CharField(max_length=255, required=False, allow_blank=True)
    language = serializers.ChoiceField(choices=["en", "ur"], required=False)
    digits = serializers.ChoiceField(choices=["western", "urdu"], required=False)
    expiry_warning_days = serializers.IntegerField(min_value=0, required=False)
    allow_negative_stock = serializers.BooleanField(required=False)
    second_backup_folder = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def update(self, instance, validated_data):
        shop = instance.shop
        owner = self.context["request"].user

        shop_updated = False
        owner_updated = False

        if "shop_name" in validated_data:
            shop.name = validated_data.pop("shop_name")
            shop_updated = True

        if "shop_phone" in validated_data:
            shop.phone_number = validated_data.pop("shop_phone")
            shop_updated = True

        if "owner_name" in validated_data:
            owner.name = validated_data.pop("owner_name")
            owner_updated = True

        if "owner_phone" in validated_data:
            owner.phone_number = validated_data.pop("owner_phone")
            owner_updated = True

        if shop_updated:
            shop.save(update_fields=["name", "phone_number"])

        if owner_updated:
            owner.save(update_fields=["name", "phone_number"])

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()
        return instance

    def to_representation(self, instance):
        owner = self.context["request"].user

        return {
            "shop_name": instance.shop.name,
            "shop_phone": instance.shop.phone_number,
            "owner_name": owner.name,
            "owner_phone": owner.phone_number,
            "address": instance.address,
            "receipt_footer": instance.receipt_footer,
            "language": instance.language,
            "digits": instance.digits,
            "expiry_warning_days": instance.expiry_warning_days,
            "allow_negative_stock": instance.allow_negative_stock,
            "second_backup_folder": instance.second_backup_folder,
        }


class StaffSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "name", "phone_number", "role", "is_active"]
        read_only_fields = fields


class CreateStaffSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    phone_number = serializers.CharField(max_length=20)
    pin = serializers.CharField(min_length=4, max_length=6, trim_whitespace=False, write_only=True)
    confirm_pin = serializers.CharField(min_length=4, max_length=6, trim_whitespace=False, write_only=True)

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Staff name is required.")
        return value

    def validate_phone_number(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Phone number is required.")
        return value

    def validate_pin(self, value):
        if not value.isdigit():
            raise serializers.ValidationError("PIN must contain only numbers.")
        return value

    def validate_confirm_pin(self, value):
        if not value.isdigit():
            raise serializers.ValidationError("PIN must contain only numbers.")
        return value

    def validate(self, attrs):
        if attrs["pin"] != attrs["confirm_pin"]:
            raise serializers.ValidationError({
                "confirm_pin": "PINs do not match."
            })
        return attrs


class ChangePinSerializer(serializers.Serializer):
    current_pin = serializers.CharField(
        min_length=4, max_length=6, write_only=True, trim_whitespace=False
    )
    new_pin = serializers.CharField(
        min_length=4, max_length=6, write_only=True, trim_whitespace=False
    )

    def validate_current_pin(self, value):
        if not value.isdigit():
            raise serializers.ValidationError("PIN must contain only numbers.")
        return value

    def validate_new_pin(self, value):
        if not value.isdigit():
            raise serializers.ValidationError("PIN must contain only numbers.")
        return value

    def validate(self, attrs):
        user = self.context["request"].user

        if user.is_locked():
            raise serializers.ValidationError({
                "current_pin": "Account is temporarily locked."
            })

        if not user.check_pin(attrs["current_pin"]):
            user.register_failed_attempt()
            raise serializers.ValidationError({
                "current_pin": "Incorrect current PIN."
            })

        user.reset_attempts()
        return attrs
