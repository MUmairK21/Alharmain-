
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.db import transaction
from django.db.models import Max, F, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from apps.accounts.models import Shop
from apps.catalog.models import Product
from apps.customers.models import Customer, CustomerLedger
from apps.stock.models import StockBatch, StockMovement
from apps.stock.services import ensure_legacy_batches, sync_product_stock

from apps.sales.models import (
    Sale,
    SaleItem,
    SalePayment,
    SaleReturn,
    SaleReturnItem,
)
from apps.sales.serializers import (
    SaleSerializer,
    ReturnSaleListSerializer,
    SaleReturnSerializer,
)


ZERO = Decimal("0.00")
ONE = Decimal("1")
TWO_PLACES = Decimal("0.01")


def money(value):
    return Decimal(str(value)).quantize(
        TWO_PLACES,
        rounding=ROUND_HALF_UP,
    )


def to_decimal(value, default="0"):
    try:
        return Decimal(
            str(value if value not in (None, "") else default)
        )
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Invalid numeric value.")


def get_next_bill_number(shop, year, month):
    last_bill = Sale.objects.filter(
        store=shop,
        bill_year=year,
        bill_month=month,
    ).aggregate(
        max_bill=Max("bill_no")
    )["max_bill"]

    return (last_bill or 0) + 1


def get_returned_quantity(sale_item):
    result = SaleReturnItem.objects.filter(
        sale_item=sale_item
    ).aggregate(
        total=Sum("qty")
    )

    return result["total"] or ZERO


def get_return_allocation(sale, return_total):
    """
    Calculate how much of this return was previously paid.

    Previous returns are deducted first so the same paid amount
    cannot be refunded more than once.
    """

    previous_returns = sale.returns.aggregate(
        total=Sum("total"),
        paid=Sum("paid"),
    )

    previous_return_total = previous_returns["total"] or ZERO
    previous_return_paid = previous_returns["paid"] or ZERO

    remaining_sale_value = max(
        sale.total - previous_return_total,
        ZERO,
    )

    remaining_paid = max(
        sale.paid - previous_return_paid,
        ZERO,
    )

    if remaining_sale_value <= ZERO or remaining_paid <= ZERO:
        paid_percentage = ZERO
    else:
        paid_percentage = min(
            remaining_paid / remaining_sale_value,
            ONE,
        )

    paid_amount = money(
        Decimal(str(return_total)) * paid_percentage
    )

    paid_amount = min(
        paid_amount,
        remaining_paid,
    )

    paid_amount = max(
        paid_amount,
        ZERO,
    )

    unpaid_amount = money(
        Decimal(str(return_total)) - paid_amount
    )

    return {
        "paid_percentage": paid_percentage,
        "paid": money(paid_amount),
        "unpaid": unpaid_amount,
        "remaining_sale_value": remaining_sale_value,
        "remaining_paid": remaining_paid,
    }


def get_returned_item_earning(sale, sale_item, quantity):
    """
    Calculate the net earnings associated with the returned quantity.
    Sale discount is allocated proportionally across product earnings.
    """

    total_earnings = max(sale.total_earnings, ZERO)
    net_earnings = max(total_earnings - sale.discount, ZERO)

    if (
        total_earnings <= ZERO
        or net_earnings <= ZERO
        or sale_item.qty <= ZERO
    ):
        return ZERO

    item_earning = sale_item.earning

    if item_earning == ZERO:
        item_earning = (
            (sale_item.unit_price - sale_item.cost_at_sale)
            * sale_item.qty
        )

    item_earning = max(item_earning, ZERO)

    item_net_earning = (
        net_earnings * item_earning / total_earnings
    )

    return (
        item_net_earning
        * quantity
        / sale_item.qty
    )


def get_return_earning_reversal(
    sale,
    sale_item,
    quantity,
    paid_percentage,
):
    """
    Reverse only the earnings previously recognized for the
    returned quantity.
    """

    returned_earning = get_returned_item_earning(
        sale,
        sale_item,
        quantity,
    )

    return money(
        returned_earning * paid_percentage
    )


class NextBillNumberView(APIView):

    def get(self, request):
        shop_id = request.query_params.get("shop")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        shop = get_object_or_404(Shop, pk=shop_id)

        today = timezone.localdate()
        year = today.year
        month = today.month

        bill_no = get_next_bill_number(shop, year, month)

        return Response({
            "bill_year": year,
            "bill_month": month,
            "bill_no": bill_no,
            "bill_number": f"{year}-{month}-{bill_no}",
        })


class SaleListCreateView(APIView):

    def get(self, request):
        shop_id = request.query_params.get("shop")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        sales = Sale.objects.filter(
            store_id=shop_id
        ).select_related(
            "customer"
        ).prefetch_related(
            "items",
            "payments",
        )

        return Response(SaleSerializer(sales, many=True).data)

    @transaction.atomic
    def post(self, request):
        shop_id = request.data.get("shop_id")
        customer_id = request.data.get(
            "customer_id",
            request.data.get("customerId"),
        )

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        shop = get_object_or_404(
            Shop.objects.select_for_update(),
            pk=shop_id,
        )

        items_data = request.data.get("items", [])

        if not isinstance(items_data, list) or not items_data:
            return Response(
                {"message": "A sale must contain at least one product."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment_method = str(
            request.data.get(
                "payment_method",
                request.data.get("payment", "cash"),
            )
        ).lower()

        if payment_method not in ("cash", "bank", "udhaar"):
            return Response(
                {"message": "Invalid payment method."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            discount = to_decimal(request.data.get("discount", 0))

            if discount < ZERO:
                raise ValueError("Discount cannot be negative.")

            prepared_items = []
            subtotal = ZERO

            for item_data in items_data:
                product_id = item_data.get(
                    "product",
                    item_data.get("id"),
                )

                quantity = to_decimal(
                    item_data.get(
                        "qty",
                        item_data.get("quantity"),
                    )
                )

                if quantity <= ZERO:
                    raise ValueError(
                        "Product quantity must be greater than zero."
                    )

                product = Product.objects.select_for_update().get(
                    pk=product_id,
                    store=shop,
                    is_active=True,
                )

                ensure_legacy_batches(product)

                selected_batch_id = item_data.get("batch_id")

                if selected_batch_id:
                    selected_batch = StockBatch.objects.select_for_update().filter(
                        pk=selected_batch_id,
                        product=product,
                        location="shop",
                        qty_remaining__gt=0,
                    ).first()

                    if not selected_batch:
                        raise ValueError(
                            f"Selected batch is not available for "
                            f"{product.name_en}. Please select another batch."
                        )

                    if selected_batch.qty_remaining < quantity:
                        raise ValueError(
                            f"Not enough stock in the selected batch for "
                            f"{product.name_en}. "
                            f"Available in this batch: "
                            f"{selected_batch.qty_remaining}"
                        )

                    allocations = [(selected_batch, quantity)]

                    cost_total = (
                        quantity * selected_batch.cost_price
                    )

                    unit_price = (
                        selected_batch.sale_price
                        if selected_batch.sale_price > ZERO
                        else product.sale_price
                    )

                else:
                    batches = list(
                        StockBatch.objects.select_for_update()
                        .filter(
                            product=product,
                            location="shop",
                            qty_remaining__gt=0,
                        )
                        .order_by(
                            F("expiry_date").asc(nulls_last=True),
                            "created_at",
                            "id",
                        )
                    )

                    available = sum(
                        (batch.qty_remaining for batch in batches),
                        ZERO,
                    )

                    if available < quantity:
                        raise ValueError(
                            f"Not enough shop stock for {product.name_en}. "
                            f"Available: {available}"
                        )

                    remaining = quantity
                    allocations = []
                    cost_total = ZERO

                    for batch in batches:
                        if remaining <= ZERO:
                            break

                        taken = min(
                            batch.qty_remaining,
                            remaining,
                        )

                        allocations.append((batch, taken))

                        cost_total += taken * batch.cost_price
                        remaining -= taken

                    unit_price = product.sale_price

                line_total = money(
                    quantity * unit_price
                )

                average_cost = (
                    cost_total / quantity
                ).quantize(TWO_PLACES)

                subtotal += line_total

                prepared_items.append({
                    "product": product,
                    "quantity": quantity,
                    "unit_price": unit_price,
                    "line_total": line_total,
                    "cost_at_sale": average_cost,
                    "allocations": allocations,
                })

            if discount > subtotal:
                raise ValueError(
                    "Discount cannot be greater than subtotal."
                )

            total = money(subtotal - discount)

            if payment_method == "udhaar":
                paid = ZERO
            else:
                paid = to_decimal(
                    request.data.get("paid", total)
                )

            # TEMPORARY DEBUG OUTPUT
            print("\n========== SALE PAYMENT DEBUG ==========")
            print("Frontend paid amount:", request.data.get("paid"))
            print("Backend subtotal:", subtotal)
            print("Backend discount:", discount)
            print("Backend total:", total)
            print("Backend paid:", paid)
            print("Backend balance:", money(total - paid))

            for item in prepared_items:
                print({
                    "product": item["product"].name_en,
                    "quantity": item["quantity"],
                    "unit_price": item["unit_price"],
                    "line_total": item["line_total"],
                })

            print("========================================\n")

            if paid < ZERO or paid > total:
                raise ValueError(
                    "Received amount must be between zero and the bill total."
                )

            balance_due = money(total - paid)

            customer = None

            if customer_id:
                customer = get_object_or_404(
                    Customer.objects.select_for_update(),
                    pk=customer_id,
                    store=shop,
                    active=True,
                )

            if balance_due > ZERO and not customer:
                raise ValueError(
                    "Select a customer when the bill has an unpaid amount."
                )

            today = timezone.localdate()
            bill_year = today.year
            bill_month = today.month

            bill_no = get_next_bill_number(
                shop,
                bill_year,
                bill_month,
            )

            bill_number = f"{bill_year}-{bill_month}-{bill_no}"

            sale = Sale.objects.create(
                store=shop,
                customer=customer,
                bill_year=bill_year,
                bill_month=bill_month,
                bill_no=bill_no,
                subtotal=subtotal,
                discount=discount,
                total=total,
                paid=paid,
                balance_due=balance_due,
                payment_method=payment_method,
            )

            total_earnings = ZERO

            for item in prepared_items:
                product = item["product"]

                for batch, quantity in item["allocations"]:
                    batch.qty_remaining -= quantity

                    batch.save(
                        update_fields=[
                            "qty_remaining",
                            "updated_at",
                        ]
                    )

                    StockMovement.objects.create(
                        product=product,
                        batch=batch,
                        movement_type="adjustment",
                        from_location="shop",
                        to_location="",
                        quantity=quantity,
                        reference=f"Sale #{bill_number}",
                        notes=(
                            f"Stock deducted from batch "
                            f"{batch.batch_no} for sale "
                            f"bill #{bill_number}."
                        ),
                    )

                item_earning = money(
                    (
                        item["unit_price"] - item["cost_at_sale"]
                    ) * item["quantity"]
                )

                SaleItem.objects.create(
                    sale=sale,
                    product=product,
                    product_name=product.name_en,
                    qty=item["quantity"],
                    unit_price=item["unit_price"],
                    line_total=item["line_total"],
                    cost_at_sale=item["cost_at_sale"],
                    earning=item_earning,
                )

                total_earnings += item_earning

                sync_product_stock(product)

            sale.total_earnings = money(total_earnings)
            sale.save(update_fields=["total_earnings"])

            net_earnings = max(
                sale.total_earnings - sale.discount,
                ZERO,
            )

            initial_earning = ZERO

            if paid > ZERO and total > ZERO:
                initial_earning = money(
                    net_earnings * paid / total
                )

                if paid == total:
                    initial_earning = net_earnings

            if paid > ZERO and payment_method in ("cash", "bank"):
                SalePayment.objects.create(
                    sale=sale,
                    method=payment_method,
                    amount=paid,
                    earning_recognized=initial_earning,
                )

            if customer and balance_due > ZERO:
                CustomerLedger.objects.create(
                    customer=customer,
                    entry_type="sale",
                    amount=balance_due,
                    reference=f"Sale bill #{bill_number}",
                    notes="Udhaar from sale.",
                )

            sale = Sale.objects.select_related(
                "customer"
            ).prefetch_related(
                "items",
                "payments",
            ).get(pk=sale.pk)

            return Response(
                SaleSerializer(sale).data,
                status=status.HTTP_201_CREATED,
            )

        except Product.DoesNotExist:
            return Response(
                {
                    "message": (
                        "One or more products do not belong to this "
                        "shop or are inactive."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Customer.DoesNotExist:
            return Response(
                {
                    "message": (
                        "Customer does not belong to this shop or is inactive."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except (ValueError, InvalidOperation) as error:
            return Response(
                {"message": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )


class SaleDetailView(APIView):

    def get(self, request, pk):
        shop_id = request.query_params.get("shop")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        sale = get_object_or_404(
            Sale.objects.select_related(
                "customer"
            ).prefetch_related(
                "items",
                "payments",
            ),
            pk=pk,
            store_id=shop_id,
        )

        return Response(SaleSerializer(sale).data)


class SaleReturnListCreateView(APIView):

    def get(self, request):
        shop_id = request.query_params.get("shop")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        sales = Sale.objects.filter(
            store_id=shop_id,
            status="completed",
        ).select_related(
            "customer"
        ).prefetch_related(
            "items__return_items",
            "returns",
        ).order_by("-created_at")

        return Response(
            ReturnSaleListSerializer(sales, many=True).data
        )

    @transaction.atomic
    def post(self, request):
        shop_id = request.data.get("shop_id")
        sale_id = request.data.get("sale_id")
        items_data = request.data.get("items", [])

        refund_type = str(
            request.data.get("refund_type", "")
        ).lower()

        restock_to = str(
            request.data.get("restock_to", "")
        ).lower()

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not sale_id:
            return Response(
                {"message": "Sale ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(items_data, list) or not items_data:
            return Response(
                {"message": "Select at least one item to return."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if refund_type not in ("cash", "udhaar_adjust", "exchange"):
            return Response(
                {"message": "Invalid refund type."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if restock_to not in ("shop", "damaged"):
            return Response(
                {"message": "Invalid return destination."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            shop = get_object_or_404(
                Shop.objects.select_for_update(),
                pk=shop_id,
            )

            sale = get_object_or_404(
                Sale.objects.select_for_update(),
                pk=sale_id,
                store=shop,
                status="completed",
            )

            prepared_items = []
            total = ZERO
            processed_sale_item_ids = set()

            for item_data in items_data:
                sale_item_id = item_data.get(
                    "sale_item_id",
                    item_data.get("id"),
                )

                if not sale_item_id:
                    raise ValueError("Sale item ID is required.")

                if str(sale_item_id) in processed_sale_item_ids:
                    raise ValueError(
                        "A sale item cannot be included more than once."
                    )

                processed_sale_item_ids.add(str(sale_item_id))

                quantity = to_decimal(
                    item_data.get(
                        "qty",
                        item_data.get("quantity"),
                    )
                )

                if quantity <= ZERO:
                    raise ValueError(
                        "Return quantity must be greater than zero."
                    )

                if quantity != quantity.quantize(Decimal("0.1")):
                    raise ValueError(
                        "Return quantity cannot have more than one decimal "
                        "place because the current stock models support "
                        "one decimal place."
                    )

                sale_item = get_object_or_404(
                    SaleItem.objects.select_for_update().select_related(
                        "product"
                    ),
                    pk=sale_item_id,
                    sale=sale,
                )

                already_returned = get_returned_quantity(sale_item)
                remaining_quantity = sale_item.qty - already_returned

                if quantity > remaining_quantity:
                    raise ValueError(
                        f"Cannot return {quantity} of "
                        f"{sale_item.product_name}. "
                        f"Remaining returnable quantity: "
                        f"{remaining_quantity}."
                    )

                line_total = money(
                    quantity * sale_item.unit_price
                )

                total += line_total

                prepared_items.append({
                    "sale_item": sale_item,
                    "product": sale_item.product,
                    "quantity": quantity,
                    "unit_price": sale_item.unit_price,
                    "line_total": line_total,
                })

            total = money(total)

            if total <= ZERO:
                raise ValueError(
                    "Return amount must be greater than zero."
                )

            allocation = get_return_allocation(
                sale,
                total,
            )

            return_paid = allocation["paid"]
            return_unpaid = allocation["unpaid"]
            paid_percentage = allocation["paid_percentage"]

            # A return cannot reduce this sale's Udhaar below zero.
            if return_unpaid > sale.balance_due:
                raise ValueError(
                    "The unpaid portion of this return "
                    f"(Rs. {return_unpaid}) is greater than this sale's "
                    f"outstanding Udhaar (Rs. {sale.balance_due}). "
                    "Please check the sale's payment history."
                )

            customer = sale.customer

            if return_unpaid > ZERO:
                if not customer:
                    raise ValueError(
                        "This sale has an unpaid return portion but no "
                        "customer is attached to it."
                    )

                customer = Customer.objects.select_for_update().get(
                    pk=customer.pk,
                    store=shop,
                )

                current_balance = CustomerLedger.objects.filter(
                    customer=customer
                ).aggregate(
                    balance=Sum("amount")
                )["balance"] or ZERO

                if current_balance < return_unpaid:
                    raise ValueError(
                        "The customer's current Udhaar balance is lower "
                        "than the unpaid portion of this return."
                    )

            for item in prepared_items:
                item["earning_reversed"] = get_return_earning_reversal(
                    sale,
                    item["sale_item"],
                    item["quantity"],
                    paid_percentage,
                )

            sale_return = SaleReturn.objects.create(
                sale=sale,
                store=shop,
                refund_type=refund_type,
                restock_to=restock_to,
                total=total,
                paid=return_paid,
                unpaid=return_unpaid,
            )

            for item in prepared_items:
                sale_item = item["sale_item"]
                product = item["product"]
                quantity = item["quantity"]

                SaleReturnItem.objects.create(
                    sale_return=sale_return,
                    sale_item=sale_item,
                    product=product,
                    qty=quantity,
                    unit_price=item["unit_price"],
                    line_total=item["line_total"],
                    earning_reversed=item["earning_reversed"],
                )

                batch = StockBatch.objects.create(
                    product=product,
                    location="shop",
                    batch_no=f"RET-{sale_return.id}-{sale_item.id}",
                    qty_received=quantity,
                    qty_remaining=(
                        quantity if restock_to == "shop"
                        else Decimal("0.0")
                    ),
                    cost_price=sale_item.cost_at_sale,
                    sale_price=sale_item.unit_price,
                )

                if restock_to == "shop":
                    StockMovement.objects.create(
                        product=product,
                        batch=batch,
                        movement_type="adjustment",
                        from_location="",
                        to_location="shop",
                        quantity=quantity,
                        reference=f"Return #{sale_return.id}",
                        notes=(
                            f"Returned against sale bill "
                            f"#{sale.bill_number}. "
                            f"Product added back to shop stock."
                        ),
                    )
                else:
                    StockMovement.objects.create(
                        product=product,
                        batch=batch,
                        movement_type="damage",
                        from_location="shop",
                        to_location="",
                        quantity=quantity,
                        reference=f"Return #{sale_return.id}",
                        notes=(
                            f"Returned against sale bill "
                            f"#{sale.bill_number}. "
                            f"Product marked as damaged."
                        ),
                    )

                sync_product_stock(product)

            # The original sale's paid amount remains historical.
            # Only its outstanding balance is reduced by the unpaid
            # portion of the returned goods.
            if return_unpaid > ZERO:
                sale.balance_due = money(
                    sale.balance_due - return_unpaid
                )

                sale.save(
                    update_fields=["balance_due"]
                )

                CustomerLedger.objects.create(
                    customer=customer,
                    entry_type="return",
                    amount=-return_unpaid,
                    reference=f"Return #{sale_return.id}",
                    notes=(
                        f"Udhaar reduced by Rs. {return_unpaid} "
                        f"for return against sale bill "
                        f"#{sale.bill_number}. "
                        f"Paid portion: Rs. {return_paid}."
                    ),
                )

            sale_return = SaleReturn.objects.select_related(
                "sale",
                "store",
            ).prefetch_related(
                "items__product",
            ).get(pk=sale_return.pk)

            return Response(
                SaleReturnSerializer(sale_return).data,
                status=status.HTTP_201_CREATED,
            )

        except (ValueError, InvalidOperation) as error:
            return Response(
                {"message": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )


class SaleReturnDetailView(APIView):

    def get(self, request, pk):
        shop_id = request.query_params.get("shop")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        sale_return = get_object_or_404(
            SaleReturn.objects.select_related(
                "sale",
                "store",
            ).prefetch_related(
                "items__product",
            ),
            pk=pk,
            store_id=shop_id,
        )

        return Response(
            SaleReturnSerializer(sale_return).data
        )
