
from decimal import Decimal

from django.db.models import F, Sum, DecimalField, ExpressionWrapper
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied

from apps.catalog.models import Product
from apps.stock.models import StockBatch
from apps.stock.services import ensure_legacy_batches

from .models import (
    Sale,
    SaleItem,
    SalePayment,
    SaleReturn,
    SaleReturnItem,
)


class DashboardSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if user.role != "Owner":
            raise PermissionDenied(
                "Only shop owners can access dashboard statistics."
            )

        shop_id = user.shop_id

        today = timezone.localdate()
        month_start = today.replace(day=1)
        year_start = today.replace(month=1, day=1)

        zero = Decimal("0.00")

        def calculate_period(start_date):

            # Completed sales within the selected period
            sales = Sale.objects.filter(
                store_id=shop_id,
                status="completed",
                created_at__date__gte=start_date,
                created_at__date__lte=today,
            )

            # Total sales after bill discounts
            sales_total = sales.aggregate(
                total=Sum("total")
            )["total"] or zero

            # Calculate profit product by product:
            # Quantity × (Sale Price - Purchase Price)
            product_earnings = SaleItem.objects.filter(
                sale__in=sales
            ).aggregate(
                total=Sum(
                    ExpressionWrapper(
                        F("qty") * (
                            F("unit_price") - F("cost_at_sale")
                        ),
                        output_field=DecimalField(
                            max_digits=20,
                            decimal_places=2,
                        ),
                    )
                )
            )["total"] or zero

            # Deduct discounts given on bills
            discount_total = sales.aggregate(
                total=Sum("discount")
            )["total"] or zero

            # Returns made during this period
            returns = SaleReturn.objects.filter(
                store_id=shop_id,
                created_at__date__gte=start_date,
                created_at__date__lte=today,
            )

            # Deduct the amount refunded to customers
            returned_total = returns.aggregate(
                total=Sum("total")
            )["total"] or zero

            # Restore purchase cost only for products returned
            # to usable shop stock
            recovered_cost = SaleReturnItem.objects.filter(
                sale_return__in=returns,
                sale_return__restock_to="shop",
            ).aggregate(
                total=Sum(
                    ExpressionWrapper(
                        F("qty") * F("sale_item__cost_at_sale"),
                        output_field=DecimalField(
                            max_digits=20,
                            decimal_places=2,
                        ),
                    )
                )
            )["total"] or zero

            # Final earnings:
            # Product profit - Discounts - Refunds + Recovered cost
            earnings = (
                product_earnings
                - discount_total
                - returned_total
                + recovered_cost
            )

            return {
                "sales": sales_total,
                "earnings": earnings,
            }

        # Financial statistics
        today_data = calculate_period(today)
        month_data = calculate_period(month_start)
        year_data = calculate_period(year_start)

        # Cash received through cash payments
        cash_received = SalePayment.objects.filter(
            sale__store_id=shop_id,
            sale__status="completed",
            method="cash",
        ).aggregate(
            total=Sum("amount")
        )["total"] or zero

        # Deduct cash refunds
        cash_refunded = SaleReturn.objects.filter(
            store_id=shop_id,
            refund_type="cash",
        ).aggregate(
            total=Sum("total")
        )["total"] or zero

        cash_in_hand = cash_received - cash_refunded

        # Low stock count
        products = Product.objects.filter(
            store_id=shop_id,
            is_active=True,
        )

        low_stock_count = 0

        for product in products:
            ensure_legacy_batches(product)

            shop_quantity = StockBatch.objects.filter(
                product=product,
                location="shop",
            ).aggregate(
                total=Sum("qty_remaining")
            )["total"] or Decimal("0")

            if shop_quantity <= product.min_stock:
                low_stock_count += 1

        # Expiry count
        expiry_count = StockBatch.objects.filter(
            product__store_id=shop_id,
            product__is_active=True,
            qty_remaining__gt=0,
            expiry_date__isnull=False,
        ).count()

        return Response({
            "todaySales": str(today_data["sales"]),
            "todayEarnings": str(today_data["earnings"]),
            "cashInHand": str(cash_in_hand),

            "monthlySales": str(month_data["sales"]),
            "monthlyEarnings": str(month_data["earnings"]),

            "yearlySales": str(year_data["sales"]),
            "yearlyEarnings": str(year_data["earnings"]),

            "lowStockCount": low_stock_count,
            "expiryCount": expiry_count,
        })
