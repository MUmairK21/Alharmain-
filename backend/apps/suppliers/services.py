
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Sum
from rest_framework.exceptions import ValidationError

from apps.accounts.models import Shop
from apps.catalog.models import Product
from apps.stock.models import StockBatch, StockMovement
from apps.stock.services import (
    sync_product_stock,
    ensure_legacy_batches,
    get_next_batch_number,
)

from .models import (
    Supplier,
    Purchase,
    PurchaseItem,
    SupplierPayment,
    SupplierLedger,
)


ZERO = Decimal("0.00")
QUANTITY_PLACES = Decimal("0.1")


def validate_quantity(value):
    try:
        quantity = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({
            "quantity": "Enter a valid quantity."
        })

    if not quantity.is_finite():
        raise ValidationError({
            "quantity": "Enter a valid quantity."
        })

    if quantity <= 0:
        raise ValidationError({
            "quantity": "Quantity must be greater than zero."
        })

    if quantity != quantity.quantize(QUANTITY_PLACES):
        raise ValidationError({
            "quantity": "Quantity can have only one decimal place."
        })

    return quantity


def validate_money(value, field_name):
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({
            field_name: "Enter a valid amount."
        })

    if not amount.is_finite():
        raise ValidationError({
            field_name: "Enter a valid amount."
        })

    if amount < ZERO:
        raise ValidationError({
            field_name: "Amount cannot be negative."
        })

    return amount.quantize(Decimal("0.01"))

@transaction.atomic
def create_purchase(data):
    shop = Shop.objects.filter(
        id=data["shop_id"]
    ).first()

    if not shop:
        raise ValidationError({
            "shop_id": "Shop not found."
        })

    supplier = Supplier.objects.select_for_update().filter(
        id=data["supplier_id"],
        shop=shop,
        is_active=True
    ).first()

    if not supplier:
        raise ValidationError({
            "supplier_id": "Supplier not found."
        })

    product = Product.objects.select_for_update().filter(
        id=data["product_id"],
        store=shop,
        is_active=True
    ).first()

    if not product:
        raise ValidationError({
            "product_id": "Product not found."
        })

    quantity = validate_quantity(data["quantity"])

    unit_cost = validate_money(
        data["unit_cost"],
        "unit_cost"
    )

    sale_price = validate_money(
        data["sale_price"],
        "sale_price"
    )

    received_to = data["received_to"]

    if received_to not in [
        PurchaseItem.SHOP,
        PurchaseItem.WAREHOUSE
    ]:
        raise ValidationError({
            "received_to": "Select a valid stock location."
        })

    ensure_legacy_batches(product)
    batch_no = get_next_batch_number(product)

    total = (quantity * unit_cost).quantize(
        Decimal("0.01")
    )

    purchase = Purchase.objects.create(
        shop=shop,
        supplier=supplier,
        date=data["date"],
        total_amount=total
    )

    PurchaseItem.objects.create(
        purchase=purchase,
        product=product,
        quantity=quantity,
        unit_cost=unit_cost,
        unit_sale_price=sale_price,
        line_total=total,
        received_to=received_to,
        batch_no=batch_no,
        expiry_date=data.get("expiry_date")
    )

    batch = StockBatch.objects.create(
        product=product,
        location=received_to,
        batch_no=batch_no,
        qty_received=quantity,
        qty_remaining=quantity,
        expiry_date=data.get("expiry_date"),
        cost_price=unit_cost,
        sale_price=sale_price
    )

    StockMovement.objects.create(
        product=product,
        batch=batch,
        movement_type="purchase",
        to_location=received_to,
        quantity=quantity,
        reference=f"Purchase #{purchase.id}",
        notes=f"Supplier: {supplier.name}"
    )

    sync_product_stock(product)

    SupplierLedger.objects.create(
        supplier=supplier,
        purchase=purchase,
        entry_type=SupplierLedger.PURCHASE,
        amount=total,
        reference=f"Purchase #{purchase.id}",
        notes=f"Purchase from {supplier.name}"
    )

    return purchase

@transaction.atomic
def create_supplier_payment(supplier_id, shop_id, data):
    supplier = Supplier.objects.select_for_update().filter(
        id=supplier_id,
        shop_id=shop_id,
        is_active=True
    ).first()

    if not supplier:
        raise ValidationError({
            "supplier": "Supplier not found."
        })

    amount = validate_money(
        data["amount"],
        "amount"
    )

    if amount <= ZERO:
        raise ValidationError({
            "amount": "Payment must be greater than zero."
        })

    method = data["method"]

    if method not in [
        SupplierPayment.CASH,
        SupplierPayment.BANK,
        SupplierPayment.OTHER
    ]:
        raise ValidationError({
            "method": "Select a valid payment method."
        })

    balance = supplier.ledger_entries.aggregate(
        total=Sum("amount")
    )["total"] or ZERO

    if amount > balance:
        raise ValidationError({
            "amount": (
                f"Payment exceeds outstanding balance "
                f"({balance})."
            )
        })

    payment = SupplierPayment.objects.create(
        shop_id=shop_id,
        supplier=supplier,
        amount=amount,
        method=method,
        note=data.get("note", ""),
        date=data["date"]
    )

    SupplierLedger.objects.create(
        supplier=supplier,
        payment=payment,
        entry_type=SupplierLedger.PAYMENT,
        amount=-amount,
        reference=f"Payment #{payment.id}",
        notes=data.get("note", "")
    )

    return payment
