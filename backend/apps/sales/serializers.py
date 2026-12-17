from decimal import Decimal

from django.db.models import Sum
from rest_framework import serializers

from .models import (
    Sale,
    SaleItem,
    SalePayment,
    SaleReturn,
    SaleReturnItem,
)
from .financials import get_sale_earnings_breakdown


def get_payment_percentage(sale):
    if sale.total <= 0:
        return Decimal("0")

    percentage = sale.paid / sale.total

    return min(
        max(percentage, Decimal("0")),
        Decimal("1"),
    )


class SaleItemSerializer(serializers.ModelSerializer):
    earning = serializers.SerializerMethodField()

    class Meta:
        model = SaleItem
        fields = [
            "id",
            "product",
            "product_name",
            "qty",
            "unit_price",
            "line_total",
            "cost_at_sale",
            "earning",
        ]

    def get_earning(self, obj):
        sale = self.context.get("_current_sale")

        if sale is None or sale.pk != obj.sale_id:
            sale = obj.sale

        cache = self.context.setdefault("_sale_profit_breakdowns", {})
        breakdown = cache.get(sale.pk)

        if breakdown is None:
            breakdown = get_sale_earnings_breakdown(sale)
            cache[sale.pk] = breakdown

        return breakdown["item_recognized_earnings"].get(
            obj.id,
            Decimal("0.00"),
        )


class SalePaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalePayment
        fields = [
            "id",
            "method",
            "amount",
            "reference",
            "notes",
            "created_at",
        ]


class SaleSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(
        source="customer.name",
        read_only=True,
        default="Walk-in",
    )
    bill_number = serializers.CharField(read_only=True)
    items = SaleItemSerializer(many=True, read_only=True)
    payments = SalePaymentSerializer(many=True, read_only=True)
    total_earnings = serializers.SerializerMethodField()

    class Meta:
        model = Sale
        fields = [
            "id",
            "bill_no",
            "bill_year",
            "bill_month",
            "bill_number",
            "store",
            "customer",
            "customer_name",
            "subtotal",
            "discount",
            "total",
            "total_earnings",
            "paid",
            "balance_due",
            "payment_method",
            "status",
            "items",
            "payments",
            "created_at",
        ]
        read_only_fields = fields

    def to_representation(self, instance):
        cache = self.context.setdefault("_sale_profit_breakdowns", {})
        cache[instance.pk] = get_sale_earnings_breakdown(instance)
        self.context["_current_sale"] = instance

        try:
            return super().to_representation(instance)
        finally:
            self.context.pop("_current_sale", None)

    def get_total_earnings(self, obj):
        cache = self.context.setdefault("_sale_profit_breakdowns", {})
        breakdown = cache.get(obj.pk)

        if breakdown is None:
            breakdown = get_sale_earnings_breakdown(obj)
            cache[obj.pk] = breakdown

        return breakdown["recognized_earnings"]


class ReturnSaleItemSerializer(serializers.ModelSerializer):
    name = serializers.CharField(
        source="product_name",
        read_only=True,
    )
    productId = serializers.IntegerField(
        source="product_id",
        read_only=True,
    )
    price = serializers.DecimalField(
        source="unit_price",
        max_digits=12,
        decimal_places=2,
        read_only=True,
    )
    returnedQty = serializers.SerializerMethodField()

    class Meta:
        model = SaleItem
        fields = [
            "id",
            "name",
            "productId",
            "price",
            "qty",
            "returnedQty",
        ]

    def get_returnedQty(self, obj):
        result = obj.return_items.aggregate(
            total=Sum("qty")
        )
        return result["total"] or 0


class ReturnSaleListSerializer(serializers.ModelSerializer):
    billNumber = serializers.CharField(
        source="bill_number",
        read_only=True,
    )
    date = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )
    customer = serializers.SerializerMethodField()
    customerId = serializers.IntegerField(
        source="customer_id",
        read_only=True,
        allow_null=True,
    )
    returned = serializers.SerializerMethodField()
    returnedPaid = serializers.SerializerMethodField()
    returnedUnpaid = serializers.SerializerMethodField()
    items = ReturnSaleItemSerializer(many=True, read_only=True)

    class Meta:
        model = Sale
        fields = [
            "id",
            "billNumber",
            "date",
            "customer",
            "customerId",
            "total",
            "paid",
            "balance_due",
            "returned",
            "returnedPaid",
            "returnedUnpaid",
            "items",
        ]

    def get_customer(self, obj):
        if obj.customer:
            return obj.customer.name
        return "Walk-in"

    def get_returned(self, obj):
        result = obj.returns.aggregate(
            total=Sum("total")
        )
        return result["total"] or 0

    def get_returnedPaid(self, obj):
        result = obj.returns.aggregate(
            total=Sum("paid")
        )
        return result["total"] or 0

    def get_returnedUnpaid(self, obj):
        result = obj.returns.aggregate(
            total=Sum("unpaid")
        )
        return result["total"] or 0


class SaleReturnItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(
        source="product.name_en",
        read_only=True,
    )

    class Meta:
        model = SaleReturnItem
        fields = [
            "id",
            "sale_item",
            "product",
            "product_name",
            "qty",
            "unit_price",
            "line_total",
            "earning_reversed",
        ]


class SaleReturnSerializer(serializers.ModelSerializer):
    bill_number = serializers.CharField(
        source="sale.bill_number",
        read_only=True,
    )
    items = SaleReturnItemSerializer(many=True, read_only=True)

    class Meta:
        model = SaleReturn
        fields = [
            "id",
            "sale",
            "bill_number",
            "store",
            "refund_type",
            "restock_to",
            "total",
            "paid",
            "unpaid",
            "items",
            "created_at",
        ]
        read_only_fields = fields
