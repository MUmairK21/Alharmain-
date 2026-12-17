
from django.db import models
from django.db.models import Sum
from django.core.exceptions import ValidationError

from apps.accounts.models import Shop
from apps.catalog.models import Product


class Supplier(models.Model):
    shop = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name="suppliers"
    )

    name = models.CharField(max_length=200)
    phone = models.CharField(max_length=30, blank=True, default="")
    address = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["shop", "name"]),
            models.Index(fields=["shop", "is_active"]),
        ]

    @property
    def balance(self):
        return (
            self.ledger_entries.aggregate(
                total=Sum("amount")
            )["total"] or 0
        )

    def __str__(self):
        return self.name


class Purchase(models.Model):
    shop = models.ForeignKey(
        Shop,
        on_delete=models.PROTECT,
        related_name="purchases"
    )

    supplier = models.ForeignKey(
        Supplier,
        on_delete=models.PROTECT,
        related_name="purchases"
    )

    date = models.DateField()

    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
        indexes = [
            models.Index(fields=["shop", "date"]),
            models.Index(fields=["supplier", "date"]),
        ]

    def delete(self, *args, **kwargs):
        raise ValidationError(
            "Purchase records cannot be deleted."
        )

    def __str__(self):
        return f"Purchase #{self.pk} - {self.supplier.name}"


class PurchaseItem(models.Model):
    SHOP = "shop"
    WAREHOUSE = "warehouse"

    LOCATION_CHOICES = [
        (SHOP, "Shop"),
        (WAREHOUSE, "Warehouse"),
    ]

    purchase = models.ForeignKey(
        Purchase,
        on_delete=models.PROTECT,
        related_name="items"
    )

    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="purchase_items"
    )

    quantity = models.DecimalField(
        max_digits=12,
        decimal_places=1
    )

    # Purchase price per unit
    unit_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    # Selling price per unit
    unit_sale_price = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    line_total = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    received_to = models.CharField(
        max_length=20,
        choices=LOCATION_CHOICES
    )

    batch_no = models.CharField(
        max_length=100,
        blank=True,
        default=""
    )

    expiry_date = models.DateField(
        null=True,
        blank=True
    )

    def delete(self, *args, **kwargs):
        raise ValidationError(
            "Purchase items cannot be deleted."
        )

    def __str__(self):
        return f"{self.product.name_en} - {self.quantity}"

class SupplierPayment(models.Model):
    CASH = "Cash"
    BANK = "Bank"
    OTHER = "Other"

    METHOD_CHOICES = [
        (CASH, "Cash"),
        (BANK, "Bank"),
        (OTHER, "Other"),
    ]

    shop = models.ForeignKey(
        Shop,
        on_delete=models.PROTECT,
        related_name="supplier_payments"
    )

    supplier = models.ForeignKey(
        Supplier,
        on_delete=models.PROTECT,
        related_name="payments"
    )

    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    method = models.CharField(
        max_length=20,
        choices=METHOD_CHOICES
    )

    note = models.TextField(blank=True, default="")
    date = models.DateField()

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
        indexes = [
            models.Index(fields=["shop", "date"]),
            models.Index(fields=["supplier", "date"]),
        ]

    def delete(self, *args, **kwargs):
        raise ValidationError(
            "Supplier payments cannot be deleted."
        )

    def __str__(self):
        return f"{self.supplier.name} - {self.amount}"


class SupplierLedger(models.Model):
    PURCHASE = "purchase"
    PAYMENT = "payment"
    OPENING = "opening"

    ENTRY_CHOICES = [
        (PURCHASE, "Purchase"),
        (PAYMENT, "Payment"),
        (OPENING, "Opening Balance"),
    ]

    supplier = models.ForeignKey(
        Supplier,
        on_delete=models.PROTECT,
        related_name="ledger_entries"
    )

    purchase = models.ForeignKey(
        Purchase,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="ledger_entries"
    )

    payment = models.ForeignKey(
        SupplierPayment,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="ledger_entries"
    )

    entry_type = models.CharField(
        max_length=20,
        choices=ENTRY_CHOICES
    )

    # Positive = amount we owe supplier.
    # Negative = payment made to supplier.
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    reference = models.CharField(
        max_length=150,
        blank=True,
        default=""
    )

    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["supplier", "created_at"]),
        ]

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValidationError(
                "Supplier ledger entries cannot be modified."
            )
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError(
            "Supplier ledger entries cannot be deleted."
        )

    def __str__(self):
        return f"{self.supplier.name} - {self.amount}"
