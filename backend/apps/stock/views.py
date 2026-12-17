
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.shortcuts import get_object_or_404
from django.db import transaction
from django.db.models import Sum, Q
from django.db import models

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from rest_framework import status

from apps.accounts.models import Shop
from apps.catalog.models import Product

from .models import StockBatch, StockMovement
from .serializers import (
    StockBatchSerializer,
    StockMovementSerializer,
)
from .services import (
    ensure_legacy_batches,
    get_product_stock_purchase_value,
    get_next_batch_number,
    adjust_stock,
    transfer_stock,
    mark_batch_damaged,
)


def get_shop(request):

    shop_id = (
        request.query_params.get("shop")
        or request.data.get("shop_id")
    )

    if not shop_id:
        raise ValidationError({
            "shop": "Shop ID is required."
        })

    return get_object_or_404(
        Shop,
        id=shop_id
    )


def product_data(product):

    ensure_legacy_batches(product)

    shop = (
        StockBatch.objects.filter(
            product=product,
            location="shop"
        ).aggregate(
            total=Sum("qty_remaining")
        )["total"]
        or Decimal("0")
    )

    warehouse = (
        StockBatch.objects.filter(
            product=product,
            location="warehouse"
        ).aggregate(
            total=Sum("qty_remaining")
        )["total"]
        or Decimal("0")
    )

    purchase_value = get_product_stock_purchase_value(product)
    sale_value = (
        StockBatch.objects.filter(
            product=product,
            qty_remaining__gt=0
        ).aggregate(
            total=Sum(
                models.ExpressionWrapper(
                    models.F("qty_remaining") * models.F("sale_price"),
                    output_field=models.DecimalField(max_digits=24, decimal_places=3)
                )
            )
        )["total"] or Decimal("0")
    )

    return {
        "id": product.id,
        "name": product.name_en,
        "ur": product.name_ur,
        "category": product.category,
        "price": str(product.sale_price),
        "cost": str(product.cost_price),
        "shop": str(shop),
        "warehouse": str(warehouse),
        "min": str(product.min_stock),
        "total": str(shop + warehouse),
        "purchase_value": str(purchase_value),
        "sale_value": str(sale_value),
    }


class StockOverviewView(APIView):

    def get(self, request):

        shop = get_shop(request)

        products = Product.objects.filter(
            store=shop,
            is_active=True
        ).order_by("name_en")

        data = []

        for product in products:

            ensure_legacy_batches(product)

            data.append(
                product_data(product)
            )

        return Response(data)


class StockBatchListView(APIView):
    """
    Returns available stock batches for POS batch selection.

    Default location is shop.
    Oldest batch is returned first.
    """

    def get(self, request):

        shop = get_shop(request)

        product_id = request.query_params.get(
            "product_id"
        )

        if not product_id:
            raise ValidationError({
                "product_id": "Product ID is required."
            })

        product = get_object_or_404(
            Product,
            id=product_id,
            store=shop,
            is_active=True
        )

        # Make sure legacy stock is represented by batches.
        ensure_legacy_batches(product)

        location = request.query_params.get(
            "location",
            "shop"
        ).lower()

        if location not in ["shop", "warehouse", "all"]:
            raise ValidationError({
                "location": "Location must be shop, warehouse, or all."
            })

        batches = StockBatch.objects.filter(
            product=product,
            qty_remaining__gt=0
        )
        if location != "all":
            batches = batches.filter(location=location)

        batches = batches.select_related(
            "product"
        ).order_by(
            "created_at",
            "id"
        )

        return Response(
            StockBatchSerializer(
                batches,
                many=True
            ).data
        )


class StockBatchNextNumberView(APIView):
    def get(self, request):
        shop = get_shop(request)
        product = get_object_or_404(
            Product,
            id=request.query_params.get("product_id"),
            store=shop,
            is_active=True,
        )
        ensure_legacy_batches(product)
        return Response({"batch_no": get_next_batch_number(product)})


class StockBatchPriceUpdateView(APIView):
    @transaction.atomic
    def patch(self, request, batch_id):
        shop = get_shop(request)
        batch = get_object_or_404(
            StockBatch.objects.select_for_update().select_related("product"),
            id=batch_id,
            product__store=shop,
        )

        values = {}
        for field in ("cost_price", "sale_price"):
            if field not in request.data:
                continue
            try:
                value = Decimal(str(request.data[field]))
            except (InvalidOperation, TypeError, ValueError):
                raise ValidationError({field: "Enter a valid price."})
            if not value.is_finite() or value < 0:
                raise ValidationError({field: "Price cannot be negative."})
            if field == "sale_price" and value <= 0:
                raise ValidationError({field: "Selling price must be greater than zero."})
            values[field] = value.quantize(Decimal("0.01"))

        if not values:
            raise ValidationError("At least one batch price is required.")

        # A batch can have multiple location rows after transfers. Update all
        # rows sharing the same product and batch number so its prices stay in sync.
        StockBatch.objects.select_for_update().filter(
            product=batch.product,
            batch_no=batch.batch_no,
        ).update(**values)

        batch.refresh_from_db()
        return Response(StockBatchSerializer(batch).data)


class StockAdjustmentView(APIView):

    def post(self, request):

        shop = get_shop(request)

        try:
            shop_qty = Decimal(
                str(request.data["shop_qty"])
            )

            warehouse_qty = Decimal(
                str(request.data["warehouse_qty"])
            )

        except (
            KeyError,
            InvalidOperation,
            TypeError
        ):
            raise ValidationError(
                "Valid shop_qty and warehouse_qty are required."
            )

        product = adjust_stock(
            product_id=request.data.get("product_id"),
            shop_id=shop.id,
            shop_qty=shop_qty,
            warehouse_qty=warehouse_qty
        )

        return Response(
            product_data(product)
        )


class StockTransferView(APIView):

    @transaction.atomic
    def post(self, request):

        shop = get_shop(request)

        direction = request.data.get("direction")
        items = request.data.get("items")

        if not isinstance(items, list) or not items:
            raise ValidationError(
                "Transfer items are required."
            )

        results = []

        for item in items:

            if not isinstance(item, dict):
                raise ValidationError(
                    "Each transfer item must be an object."
                )

            product = transfer_stock(
                product_id=item.get("product_id"),
                shop_id=shop.id,
                quantity=item.get("quantity"),
                direction=direction
            )

            results.append(
                product_data(product)
            )

        return Response({
            "message": "Stock transferred successfully.",
            "products": results
        })


class LowStockView(APIView):

    def get(self, request):

        shop = get_shop(request)

        products = Product.objects.filter(
            store=shop,
            is_active=True
        ).order_by("name_en")

        data = []

        for product in products:

            ensure_legacy_batches(product)

            item = product_data(product)

            if Decimal(item["shop"]) <= product.min_stock:
                data.append(item)

        return Response(data)


class ExpiringStockView(APIView):

    def get(self, request):

        shop = get_shop(request)

        today = date.today()

        filter_value = request.query_params.get(
            "filter",
            "all"
        ).lower()

        batches = StockBatch.objects.filter(
            product__store=shop,
            product__is_active=True,
            qty_remaining__gt=0,
            expiry_date__isnull=False
        ).select_related(
            "product"
        ).order_by(
            "expiry_date",
            "created_at"
        )

        if filter_value == "expired":

            batches = batches.filter(
                expiry_date__lt=today
            )

        elif filter_value == "30 days":

            batches = batches.filter(
                expiry_date__gte=today,
                expiry_date__lte=today + timedelta(days=30)
            )

        elif filter_value == "60 days":

            batches = batches.filter(
                expiry_date__gte=today,
                expiry_date__lte=today + timedelta(days=60)
            )

        elif filter_value != "all":

            raise ValidationError(
                "Invalid expiry filter."
            )

        search = request.query_params.get(
            "search",
            ""
        ).strip()

        if search:

            batches = batches.filter(
                Q(product__name_en__icontains=search)
                | Q(product__name_ur__icontains=search)
                | Q(batch_no__icontains=search)
            )

        return Response(
            StockBatchSerializer(
                batches,
                many=True
            ).data
        )


class DamagedStockView(APIView):

    def post(self, request):

        shop = get_shop(request)

        batch = mark_batch_damaged(
            batch_id=request.data.get("batch_id"),
            shop_id=shop.id
        )

        return Response(
            StockBatchSerializer(batch).data,
            status=status.HTTP_200_OK
        )


class StockMovementListView(APIView):

    def get(self, request):

        shop = get_shop(request)

        movements = StockMovement.objects.filter(
            product__store=shop
        ).select_related(
            "product",
            "batch"
        )[:200]

        return Response(
            StockMovementSerializer(
                movements,
                many=True
            ).data
        )
