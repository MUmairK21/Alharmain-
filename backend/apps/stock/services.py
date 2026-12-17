
from decimal import Decimal
import re

from django.db import transaction
from django.db.models import Sum, F, ExpressionWrapper, DecimalField

from rest_framework.exceptions import ValidationError

from apps.catalog.models import Product
from .models import StockBatch, StockMovement


ZERO = Decimal("0.000")


def sync_product_stock(product):
    shop_total = (
        StockBatch.objects.filter(
            product=product,
            location="shop"
        ).aggregate(total=Sum("qty_remaining"))["total"]
        or ZERO
    )

    warehouse_total = (
        StockBatch.objects.filter(
            product=product,
            location="warehouse"
        ).aggregate(total=Sum("qty_remaining"))["total"]
        or ZERO
    )

    product.shop_stock = shop_total
    product.warehouse_stock = warehouse_total

    product.save(
        update_fields=[
            "shop_stock",
            "warehouse_stock",
            "updated_at"
        ]
    )




def _batch_number_value(value):
    match = re.fullmatch(r"Batch-(\d+)", value or "")
    return int(match.group(1)) if match else 0


@transaction.atomic
def ensure_batch_numbers(product):
    """Give each original batch a stable Batch-N number. Transfers inherit it."""
    batches = list(
        StockBatch.objects.select_for_update().filter(
            product=product
        ).select_related("source_batch").order_by("created_at", "id")
    )

    known_numbers = [
        _batch_number_value(batch.batch_no)
        for batch in batches
        if _batch_number_value(batch.batch_no)
    ]
    next_number = max(known_numbers, default=0) + 1
    labels = {}

    for batch in batches:
        if batch.source_batch_id:
            label = labels.get(batch.source_batch_id) or batch.source_batch.batch_no
            if not _batch_number_value(label):
                label = f"Batch-{next_number}"
                next_number += 1
        elif _batch_number_value(batch.batch_no):
            label = batch.batch_no
        else:
            label = f"Batch-{next_number}"
            next_number += 1

        labels[batch.id] = label
        if batch.batch_no != label:
            batch.batch_no = label
            batch.save(update_fields=["batch_no", "updated_at"])

    return batches


def get_next_batch_number(product):
    """Return the next number for a product; callers lock the product when creating."""
    highest = 0
    for batch_no in StockBatch.objects.filter(
        product=product
    ).values_list("batch_no", flat=True):
        highest = max(highest, _batch_number_value(batch_no))
    return f"Batch-{highest + 1}"


@transaction.atomic
def create_opening_batches(product):
    """Create Batch-1 for opening stock, including split shop/warehouse stock."""
    locked_product = Product.objects.select_for_update().get(id=product.id)
    if StockBatch.objects.filter(product=locked_product).exists():
        return

    batch_no = "Batch-1"
    for location, quantity in (
        ("shop", locked_product.shop_stock or ZERO),
        ("warehouse", locked_product.warehouse_stock or ZERO),
    ):
        if quantity <= ZERO:
            continue

        batch = StockBatch.objects.create(
            product=locked_product,
            location=location,
            batch_no=batch_no,
            qty_received=quantity,
            qty_remaining=quantity,
            cost_price=locked_product.cost_price,
            sale_price=locked_product.sale_price,
        )
        StockMovement.objects.create(
            product=locked_product,
            batch=batch,
            movement_type="opening",
            to_location=location,
            quantity=quantity,
            reference="Opening stock",
            notes="Initial product stock",
        )

@transaction.atomic
def ensure_legacy_batches(product):
    """
    Reconcile product stock with stock batches.

    Opening batches use the product's current prices when they
    are first initialized.

    Transferred batches preserve their source batch prices.

    Purchase and return batches retain their individual prices.
    """

    locked_product = Product.objects.select_for_update().get(
        id=product.id
    )

    # Only initialize missing selling prices on legacy opening batches.
    # Never rewrite their cost prices or any purchase batch's own prices.
    opening_batch_ids = list(
        StockMovement.objects.filter(
            product=locked_product,
            movement_type="opening"
        ).values_list("batch_id", flat=True).distinct()
    )
    if opening_batch_ids:
        StockBatch.objects.filter(
            product=locked_product,
            id__in=opening_batch_ids,
            sale_price=0
        ).update(sale_price=locked_product.sale_price)

        source_ids = opening_batch_ids
        while source_ids:
            descendants = StockBatch.objects.filter(
                product=locked_product,
                source_batch_id__in=source_ids
            )
            next_ids = list(descendants.values_list("id", flat=True))
            if not next_ids:
                break
            descendants.filter(sale_price=0).update(
                sale_price=locked_product.sale_price
            )
            source_ids = next_ids

    ensure_batch_numbers(locked_product)

    # Reconcile product stock with batches.
    for location, product_qty in [
        ("shop", locked_product.shop_stock),
        ("warehouse", locked_product.warehouse_stock),
    ]:

        batch_queryset = StockBatch.objects.filter(
            product=locked_product,
            location=location
        )

        batch_total = (
            batch_queryset.aggregate(
                total=Sum("qty_remaining")
            )["total"] or ZERO
        )

        product_qty = product_qty or ZERO

        additional_qty = max(
            ZERO,
            product_qty - batch_total
        )

        if additional_qty > 0:

            batch = StockBatch.objects.create(
                product=locked_product,
                location=location,
                batch_no=get_next_batch_number(locked_product),
                qty_received=additional_qty,
                qty_remaining=additional_qty,
                cost_price=locked_product.cost_price,
                sale_price=locked_product.sale_price
            )

            StockMovement.objects.create(
                product=locked_product,
                batch=batch,
                movement_type="opening",
                to_location=location,
                quantity=additional_qty,
                reference="Opening stock reconciliation",
                notes=(
                    "Additional stock valued at product "
                    "cost and selling prices."
                )
            )

    sync_product_stock(locked_product)

    product.shop_stock = locked_product.shop_stock
    product.warehouse_stock = locked_product.warehouse_stock

    return locked_product


def get_product_stock_purchase_value(product):
    """
    Calculate the purchase value of all remaining stock.
    """

    ensure_legacy_batches(product)

    total = StockBatch.objects.filter(
        product=product,
        qty_remaining__gt=0
    ).aggregate(
        total=Sum(
            ExpressionWrapper(
                F("qty_remaining") * F("cost_price"),
                output_field=DecimalField(
                    max_digits=24,
                    decimal_places=3
                )
            )
        )
    )["total"]

    return total or ZERO


@transaction.atomic
def adjust_stock(product_id, shop_id, shop_qty, warehouse_qty):

    product = Product.objects.select_for_update().get(
        id=product_id,
        store_id=shop_id,
        is_active=True
    )

    ensure_legacy_batches(product)

    targets = {
        "shop": Decimal(str(shop_qty)),
        "warehouse": Decimal(str(warehouse_qty)),
    }

    for location, target in targets.items():

        if target < 0:
            raise ValidationError("Stock cannot be negative.")

        batches = list(
            StockBatch.objects.select_for_update().filter(
                product=product,
                location=location,
                qty_remaining__gt=0
            ).order_by("expiry_date", "created_at")
        )

        current = sum(
            (batch.qty_remaining for batch in batches),
            ZERO
        )

        difference = target - current

        if difference > 0:

            batch = StockBatch.objects.create(
                product=product,
                location=location,
                batch_no=get_next_batch_number(product),
                qty_received=difference,
                qty_remaining=difference,
                cost_price=product.cost_price,
                sale_price=product.sale_price
            )

            StockMovement.objects.create(
                product=product,
                batch=batch,
                movement_type="adjustment",
                to_location=location,
                quantity=difference,
                reference="Manual stock increase"
            )

        elif difference < 0:

            remaining = abs(difference)

            for batch in batches:

                if remaining <= 0:
                    break

                take = min(
                    batch.qty_remaining,
                    remaining
                )

                batch.qty_remaining -= take

                batch.save(
                    update_fields=[
                        "qty_remaining",
                        "updated_at"
                    ]
                )

                StockMovement.objects.create(
                    product=product,
                    batch=batch,
                    movement_type="adjustment",
                    from_location=location,
                    quantity=take,
                    reference="Manual stock decrease"
                )

                remaining -= take

    sync_product_stock(product)

    return product


@transaction.atomic
def transfer_stock(product_id, shop_id, quantity, direction):

    product = Product.objects.select_for_update().get(
        id=product_id,
        store_id=shop_id,
        is_active=True
    )

    ensure_legacy_batches(product)

    if direction == "toShop":
        source = "warehouse"
        destination = "shop"

    elif direction == "toWarehouse":
        source = "shop"
        destination = "warehouse"

    else:
        raise ValidationError("Invalid transfer direction.")

    try:
        quantity = Decimal(str(quantity))
    except (TypeError, ValueError):
        raise ValidationError("A valid quantity is required.")

    if quantity <= 0:
        raise ValidationError(
            "Quantity must be greater than zero."
        )

    batches = list(
        StockBatch.objects.select_for_update().filter(
            product=product,
            location=source,
            qty_remaining__gt=0
        ).order_by("expiry_date", "created_at")
    )

    available = sum(
        (batch.qty_remaining for batch in batches),
        ZERO
    )

    if quantity > available:
        raise ValidationError(
            "Not enough stock available."
        )

    remaining = quantity

    for source_batch in batches:

        if remaining <= 0:
            break

        moved = min(
            source_batch.qty_remaining,
            remaining
        )

        source_batch.qty_remaining -= moved

        source_batch.save(
            update_fields=[
                "qty_remaining",
                "updated_at"
            ]
        )

        # Preserve both prices and the original batch reference.
        destination_batch = StockBatch.objects.create(
            product=product,
            source_batch=source_batch,
            location=destination,
            batch_no=source_batch.batch_no,
            qty_received=moved,
            qty_remaining=moved,
            expiry_date=source_batch.expiry_date,
            cost_price=source_batch.cost_price,
            sale_price=source_batch.sale_price
        )

        StockMovement.objects.create(
            product=product,
            batch=destination_batch,
            movement_type="transfer",
            from_location=source,
            to_location=destination,
            quantity=moved,
            reference="Stock transfer",
            notes=(
                f"Transferred from stock batch "
                f"#{source_batch.id}"
            )
        )

        remaining -= moved

    sync_product_stock(product)

    return product


@transaction.atomic
def mark_batch_damaged(batch_id, shop_id):

    batch_reference = StockBatch.objects.filter(
        id=batch_id,
        product__store_id=shop_id
    ).values("product_id").first()

    if not batch_reference:
        raise ValidationError("Stock batch not found.")

    product = Product.objects.select_for_update().get(
        id=batch_reference["product_id"],
        store_id=shop_id
    )

    ensure_legacy_batches(product)

    batch = StockBatch.objects.select_for_update().get(
        id=batch_id,
        product=product
    )

    quantity = batch.qty_remaining

    if quantity <= 0:
        raise ValidationError(
            "This batch has no remaining stock."
        )

    batch.qty_remaining = ZERO

    batch.save(
        update_fields=[
            "qty_remaining",
            "updated_at"
        ]
    )

    StockMovement.objects.create(
        product=product,
        batch=batch,
        movement_type="damage",
        from_location=batch.location,
        quantity=quantity,
        reference="Marked as damaged"
    )

    sync_product_stock(product)

    return batch
