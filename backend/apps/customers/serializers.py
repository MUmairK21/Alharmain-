
from decimal import Decimal

from rest_framework import serializers
from .models import Customer, CustomerLedger


class CustomerSerializer(serializers.ModelSerializer):

    balance = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True
    )

    limit = serializers.DecimalField(
        source="credit_limit",
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0")
    )

    class Meta:
        model = Customer
        fields = [
            "id",
            "name",
            "phone",
            "address",
            "balance",
            "limit",
            "active",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "balance",
            "active",
            "created_at",
        ]

    def validate_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Customer name is required."
            )

        return value

    def validate_phone(self, value):
        return value.strip()


class CustomerPaymentSerializer(serializers.Serializer):

    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01")
    )

    reference = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True
    )

    notes = serializers.CharField(
        required=False,
        allow_blank=True
    )


class CustomerLedgerSerializer(serializers.ModelSerializer):

    date = serializers.DateTimeField(
        source="created_at",
        read_only=True
    )

    type = serializers.CharField(
        source="entry_type",
        read_only=True
    )

    earning_recognized = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True
    )

    amount = serializers.SerializerMethodField()

    description = serializers.SerializerMethodField()

    class Meta:
        model = CustomerLedger
        fields = [
            "id",
            "date",
            "description",
            "amount",
            "type",
            "reference",
            "notes",
            "earning_recognized",
        ]

        read_only_fields = [
            "earning_recognized",
        ]

    def get_amount(self, obj):
        return abs(obj.amount)

    def get_description(self, obj):

        if obj.entry_type == "sale":
            return f"Sale #{obj.reference}" if obj.reference else "Sale"

        if obj.entry_type == "payment":
            return "Udhaar Collection"

        if obj.entry_type == "return":
            return "Customer Return"

        if obj.entry_type == "opening":
            return "Opening Balance"

        return obj.entry_type
