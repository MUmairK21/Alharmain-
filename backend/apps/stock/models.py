
from django.db import models
from apps.catalog.models import Product


class StockBatch(models.Model):
    SHOP = "shop"
    WAREHOUSE = "warehouse"

    LOCATION_CHOICES = [
        (SHOP, "Shop"),
        (WAREHOUSE, "Warehouse"),
    ]

    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="stock_batches"
    )

    # Tracks the original batch when stock is transferred.
    source_batch = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        related_name="transferred_batches",
        null=True,
        blank=True,
        default=None
    )

    location = models.CharField(
        max_length=20,
        choices=LOCATION_CHOICES,
        default=SHOP
    )

    batch_no = models.CharField(
        max_length=100,
        blank=True,
        default=""
    )

    qty_received = models.DecimalField(
        max_digits=12,
        decimal_places=1,
        default=0
    )

    qty_remaining = models.DecimalField(
        max_digits=12,
        decimal_places=1,
        default=0
    )

    expiry_date = models.DateField(
        null=True,
        blank=True,
        default=None
    )

    cost_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    # Selling price specific to this batch.
    sale_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["expiry_date", "created_at"]

    def __str__(self):
        return f"{self.product.name_en} - {self.batch_no}"


class StockMovement(models.Model):
    OPENING = "opening"
    PURCHASE = "purchase"
    TRANSFER = "transfer"
    ADJUSTMENT = "adjustment"
    DAMAGE = "damage"

    MOVEMENT_CHOICES = [
        (OPENING, "Opening Stock"),
        (PURCHASE, "Purchase"),
        (TRANSFER, "Transfer"),
        (ADJUSTMENT, "Adjustment"),
        (DAMAGE, "Damaged"),
    ]

    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="stock_movements"
    )

    batch = models.ForeignKey(
        StockBatch,
        on_delete=models.PROTECT,
        related_name="movements"
    )

    movement_type = models.CharField(
        max_length=20,
        choices=MOVEMENT_CHOICES,
        default=OPENING
    )

    from_location = models.CharField(
        max_length=20,
        blank=True,
        default=""
    )

    to_location = models.CharField(
        max_length=20,
        blank=True,
        default=""
    )

    quantity = models.DecimalField(
        max_digits=12,
        decimal_places=1,
        default=0
    )

    reference = models.CharField(
        max_length=150,
        blank=True,
        default=""
    )

    notes = models.TextField(
        blank=True,
        default=""
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.movement_type} - {self.product.name_en}"
