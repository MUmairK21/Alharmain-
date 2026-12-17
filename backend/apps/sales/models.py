
from django.db import models
from django.db.models import Q

from apps.accounts.models import Shop
from apps.catalog.models import Product
from apps.customers.models import Customer


class Sale(models.Model):
    PAYMENT_CHOICES = [
        ("cash", "Cash"),
        ("bank", "Bank"),
        ("udhaar", "Udhaar"),
    ]

    STATUS_CHOICES = [
        ("completed", "Completed"),
        ("cancelled", "Cancelled"),
    ]

    store = models.ForeignKey(
        Shop,
        on_delete=models.PROTECT,
        related_name="sales",
    )
    customer = models.ForeignKey(
        Customer,
        on_delete=models.PROTECT,
        related_name="sales",
        null=True,
        blank=True,
    )

    bill_year = models.PositiveSmallIntegerField(default=0, editable=False)
    bill_month = models.PositiveSmallIntegerField(default=0, editable=False)
    bill_no = models.PositiveIntegerField()

    subtotal = models.DecimalField(max_digits=12, decimal_places=2)
    discount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2)

    total_earnings = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    paid = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    balance_due = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    payment_method = models.CharField(
        max_length=20,
        choices=PAYMENT_CHOICES,
        default="cash",
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="completed",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["store", "bill_year", "bill_month", "bill_no"],
                name="unique_monthly_sale_bill_per_shop",
            ),
            models.CheckConstraint(
                condition=Q(total__gte=0),
                name="sale_total_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(paid__gte=0),
                name="sale_paid_nonnegative",
            ),
        ]

    @property
    def bill_number(self):
        return f"{self.bill_year}-{self.bill_month}-{self.bill_no}"

    def __str__(self):
        return f"Bill #{self.bill_number}"


class SaleItem(models.Model):
    sale = models.ForeignKey(
        Sale,
        on_delete=models.CASCADE,
        related_name="items",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="sale_items",
    )
    product_name = models.CharField(max_length=200)
    qty = models.DecimalField(max_digits=12, decimal_places=3)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)
    cost_at_sale = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    earning = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.product_name} x {self.qty}"


class SalePayment(models.Model):
    METHOD_CHOICES = [
        ("cash", "Cash"),
        ("bank", "Bank"),
    ]

    sale = models.ForeignKey(
        Sale,
        on_delete=models.CASCADE,
        related_name="payments",
    )
    method = models.CharField(max_length=20, choices=METHOD_CHOICES)
    amount = models.DecimalField(max_digits=12, decimal_places=2)

    earning_recognized = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    reference = models.CharField(max_length=150, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.method} - {self.amount}"


class SaleReturn(models.Model):
    REFUND_CHOICES = [
        ("cash", "Cash"),
        ("udhaar_adjust", "Udhaar Adjustment"),
        ("exchange", "Exchange"),
    ]

    RESTOCK_CHOICES = [
        ("shop", "Back to Shop"),
        ("damaged", "Damaged"),
    ]

    sale = models.ForeignKey(
        Sale,
        on_delete=models.PROTECT,
        related_name="returns",
    )
    store = models.ForeignKey(
        Shop,
        on_delete=models.PROTECT,
        related_name="sale_returns",
    )
    refund_type = models.CharField(
        max_length=20,
        choices=REFUND_CHOICES,
    )
    restock_to = models.CharField(
        max_length=20,
        choices=RESTOCK_CHOICES,
    )
    total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    paid = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    unpaid = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(total__gte=0),
                name="sale_return_total_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(paid__gte=0),
                name="sale_return_paid_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(unpaid__gte=0),
                name="sale_return_unpaid_nonnegative",
            ),
        ]

    def __str__(self):
        return f"Return #{self.id} - {self.sale.bill_number}"


class SaleReturnItem(models.Model):
    sale_return = models.ForeignKey(
        SaleReturn,
        on_delete=models.CASCADE,
        related_name="items",
    )
    sale_item = models.ForeignKey(
        SaleItem,
        on_delete=models.PROTECT,
        related_name="return_items",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="sale_return_items",
    )
    qty = models.DecimalField(max_digits=12, decimal_places=3)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)
    earning_reversed = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.product} - Return #{self.sale_return_id}"
