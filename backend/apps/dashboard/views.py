
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied

from apps.catalog.models import Product
from apps.stock.models import StockBatch
from apps.stock.services import ensure_legacy_batches

from apps.customers.models import CustomerLedger

from apps.sales.models import (
    Sale,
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
            # Actual money received directly through sale payments.
            direct_payments = SalePayment.objects.filter(
                sale__store_id=shop_id,
                sale__status="completed",
                created_at__date__gte=start_date,
                created_at__date__lte=today,
            ).aggregate(
                total=Sum("amount")
            )["total"] or zero

            # Later Udhaar collections.
            # CustomerLedger stores payment amounts as negative values.
            udhaar_collections = CustomerLedger.objects.filter(
                customer__store_id=shop_id,
                entry_type="payment",
                amount__lt=0,
                created_at__date__gte=start_date,
                created_at__date__lte=today,
            ).aggregate(
                total=Sum("amount")
            )["total"] or zero

            # Legacy direct payments without SalePayment records.
            legacy_direct_payments = Sale.objects.filter(
                store_id=shop_id,
                status="completed",
                payment_method__in=["cash", "bank"],
                paid__gt=0,
                created_at__date__gte=start_date,
                created_at__date__lte=today,
            ).exclude(
                payments__isnull=False
            ).aggregate(
                total=Sum("paid")
            )["total"] or zero

            # Total actual money received during this period.
            sales_total = (
                direct_payments
                + legacy_direct_payments
                - udhaar_collections
            )

            # Earnings from direct sale payments.
            sale_payment_earnings = SalePayment.objects.filter(
                sale__store_id=shop_id,
                sale__status="completed",
                created_at__date__gte=start_date,
                created_at__date__lte=today,
            ).aggregate(
                total=Sum("earning_recognized")
            )["total"] or zero

            # Earnings from later Udhaar payments.
            customer_payment_earnings = CustomerLedger.objects.filter(
                customer__store_id=shop_id,
                entry_type="payment",
                created_at__date__gte=start_date,
                created_at__date__lte=today,
            ).aggregate(
                total=Sum("earning_recognized")
            )["total"] or zero

            # Reverse earnings recognized on returned products.
            returned_earnings = SaleReturnItem.objects.filter(
                sale_return__store_id=shop_id,
                sale_return__created_at__date__gte=start_date,
                sale_return__created_at__date__lte=today,
            ).aggregate(
                total=Sum("earning_reversed")
            )["total"] or zero

            earnings = (
                sale_payment_earnings
                + customer_payment_earnings
                - returned_earnings
            )

            return {
                "sales": sales_total,
                "earnings": earnings,
            }

        # Today's statistics.
        today_data = calculate_period(today)

        # Monthly statistics.
        month_data = calculate_period(month_start)

        # Yearly statistics.
        year_data = calculate_period(year_start)

        # Cash received today from completed cash-payment sales.
        cash_received_today = Sale.objects.filter(
            store_id=shop_id,
            status="completed",
            payment_method="cash",
            created_at__date=today,
        ).aggregate(
            total=Sum("paid")
        )["total"] or zero

        # Actual paid refunds made today.
        cash_refunded_today = SaleReturn.objects.filter(
            store_id=shop_id,
            refund_type="cash",
            created_at__date=today,
        ).aggregate(
            total=Sum("paid")
        )["total"] or zero

        cash_in_hand = cash_received_today - cash_refunded_today

        # Low-stock calculation.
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

        # Expiry calculation.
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
