
from rest_framework import serializers
from .models import StockBatch, StockMovement


class StockBatchSerializer(serializers.ModelSerializer):
    productName = serializers.CharField(
        source="product.name_en",
        read_only=True
    )

    productUr = serializers.CharField(
        source="product.name_ur",
        read_only=True
    )

    productId = serializers.IntegerField(
        source="product_id",
        read_only=True
    )

    batchNo = serializers.CharField(
        source="batch_no",
        read_only=True
    )

    expiryDate = serializers.DateField(
        source="expiry_date",
        read_only=True
    )

    qty = serializers.DecimalField(
        source="qty_remaining",
        max_digits=12,
        decimal_places=3,
        read_only=True
    )

    costPrice = serializers.DecimalField(
        source="cost_price",
        max_digits=12,
        decimal_places=2,
        read_only=True
    )

    salePrice = serializers.DecimalField(
        source="sale_price",
        max_digits=12,
        decimal_places=2,
        read_only=True
    )

    class Meta:
        model = StockBatch
        fields = [
            "id",
            "productId",
            "productName",
            "productUr",
            "batchNo",
            "expiryDate",
            "qty",
            "location",
            "costPrice",
            "salePrice",
            "created_at",
        ]


class StockMovementSerializer(serializers.ModelSerializer):
    productName = serializers.CharField(
        source="product.name_en",
        read_only=True
    )

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "product",
            "productName",
            "batch",
            "movement_type",
            "from_location",
            "to_location",
            "quantity",
            "reference",
            "notes",
            "created_at",
        ]
