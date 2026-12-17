
from django.db import models
from django.core.validators import MinValueValidator
from apps.accounts.models import Shop


class Customer(models.Model):
    store = models.ForeignKey(
        Shop,
        on_delete=models.PROTECT,
        related_name="customers"
    )

    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)

    credit_limit = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=10000,
        validators=[MinValueValidator(0)]
    )

    active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["store", "name"]),
            models.Index(fields=["store", "phone"]),
        ]

    def __str__(self):
        return self.name


class CustomerLedger(models.Model):

    ENTRY_TYPES = [
        ("sale", "Sale"),
        ("payment", "Payment"),
        ("return", "Return"),
        ("opening", "Opening Balance"),
    ]

    customer = models.ForeignKey(
        Customer,
        on_delete=models.PROTECT,
        related_name="ledger_entries"
    )

    entry_type = models.CharField(
        max_length=20,
        choices=ENTRY_TYPES
    )

    # Positive amount increases Udhaar.
    # Negative amount decreases Udhaar.
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    # Profit recognized when this Udhaar payment is collected.
    earning_recognized = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    reference = models.CharField(
        max_length=100,
        blank=True
    )

    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["customer", "created_at"]),
        ]

    def __str__(self):
        return f"{self.customer.name} - {self.entry_type} - {self.amount}"

    def save(self, *args, **kwargs):
        if self.pk and CustomerLedger.objects.filter(pk=self.pk).exists():
            raise ValueError("Customer ledger entries cannot be modified.")

        super().save(*args, **kwargs)
