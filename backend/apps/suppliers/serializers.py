
from decimal import Decimal

from rest_framework import serializers

from .models import (
    Supplier,
    Purchase,
    PurchaseItem,
    SupplierPayment,
    SupplierLedger,
)


class SupplierSerializer(serializers.ModelSerializer):
    balance = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True
    )

    class Meta:
        model = Supplier
        fields = [
            "id",
            "name",
            "phone",
            "address",
            "balance",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "balance",
            "created_at",
            "updated_at",
        ]

class PurchaseItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(
        source="product.name_en",
        read_only=True
    )

    product_id = serializers.IntegerField(
        source="product.id",
        read_only=True
    )

    class Meta:
        model = PurchaseItem
        fields = [
            "id",
            "product_id",
            "product_name",
            "quantity",
            "unit_cost",
            "unit_sale_price",
            "line_total",
            "received_to",
            "batch_no",
            "expiry_date",
        ]
        read_only_fields = [
            "id",
            "product_id",
            "product_name",
            "line_total",
        ]

class PurchaseSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(
        source="supplier.name",
        read_only=True
    )

    supplier_id = serializers.IntegerField(
        read_only=True
    )

    items = PurchaseItemSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = Purchase
        fields = [
            "id",
            "date",
            "supplier_id",
            "supplier_name",
            "total_amount",
            "items",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "supplier_id",
            "supplier_name",
            "total_amount",
            "items",
            "created_at",
        ]


class PurchaseCreateSerializer(serializers.Serializer):
    shop_id = serializers.IntegerField()

    supplier_id = serializers.IntegerField()

    product_id = serializers.IntegerField()

    date = serializers.DateField()

    quantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=1,
        min_value=Decimal("0.1")
    )

    unit_cost = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00")
    )

    # Selling price for this particular stock batch.
    sale_price = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00")
    )

    received_to = serializers.ChoiceField(
        choices=[
            ("shop", "Shop"),
            ("warehouse", "Warehouse"),
        ]
    )

    batch_no = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True
    )

    expiry_date = serializers.DateField(
        required=False,
        allow_null=True
    )


class SupplierPaymentSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(
        source="supplier.name",
        read_only=True
    )

    supplier_id = serializers.IntegerField(
        read_only=True
    )

    type = serializers.SerializerMethodField()

    person = serializers.CharField(
        source="supplier.name",
        read_only=True
    )

    class Meta:
        model = SupplierPayment
        fields = [
            "id",
            "supplier_id",
            "supplier_name",
            "person",
            "type",
            "amount",
            "method",
            "note",
            "date",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "supplier_id",
            "supplier_name",
            "person",
            "type",
            "created_at",
        ]

    def get_type(self, obj):
        return "Supplier"


class SupplierPaymentCreateSerializer(serializers.Serializer):
    shop_id = serializers.IntegerField()

    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01")
    )

    method = serializers.ChoiceField(
        choices=[
            ("Cash", "Cash"),
            ("Bank", "Bank"),
            ("Other", "Other"),
        ]
    )

    note = serializers.CharField(
        required=False,
        allow_blank=True
    )

    date = serializers.DateField()


class SupplierLedgerSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupplierLedger
        fields = [
            "id",
            "entry_type",
            "amount",
            "reference",
            "notes",
            "purchase",
            "payment",
            "created_at",
        ]
        read_only_fields = fields
