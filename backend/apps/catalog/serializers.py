
from rest_framework import serializers
from .models import Product


class ProductSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="name_en")
    ur = serializers.CharField(
        source="name_ur",
        required=False,
        allow_blank=True
    )

    price = serializers.DecimalField(
        source="sale_price",
        max_digits=12,
        decimal_places=2
    )

    cost = serializers.DecimalField(
        source="cost_price",
        max_digits=12,
        decimal_places=2,
        required=False
    )

    shop = serializers.DecimalField(
        source="shop_stock",
        max_digits=12,
        decimal_places=1,
        required=False
    )

    warehouse = serializers.DecimalField(
        source="warehouse_stock",
        max_digits=12,
        decimal_places=1,
        required=False
    )

    min = serializers.DecimalField(
        source="min_stock",
        max_digits=12,
        decimal_places=1,
        required=False
    )

    expiry = serializers.DateField(
        source="expiry_date",
        required=False,
        allow_null=True
    )

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "ur",
            "category",
            "price",
            "cost",
            "shop",
            "warehouse",
            "min",
            "expiry",
            "emoji",
            "is_active",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        for field in [
            "sale_price",
            "cost_price",
            "shop_stock",
            "warehouse_stock",
            "min_stock",
        ]:
            value = attrs.get(field)

            if value is not None and value < 0:
                raise serializers.ValidationError({
                    field: "Value cannot be negative."
                })

        if attrs.get("sale_price", 0) <= 0:
            raise serializers.ValidationError({
                "price": "Sale price must be greater than zero."
            })

        return attrs
