from django.db import models
from apps.accounts.models import Shop


class Product(models.Model):
    store = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name="products"
    )

    name_en = models.CharField(max_length=200)
    name_ur = models.CharField(max_length=200, blank=True)
    category = models.CharField(max_length=100)

    sale_price = models.DecimalField(max_digits=12, decimal_places=2)
    cost_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    shop_stock = models.DecimalField(max_digits=12, decimal_places=1, default=0)
    warehouse_stock = models.DecimalField(max_digits=12, decimal_places=1, default=0)

    min_stock = models.DecimalField(max_digits=12, decimal_places=1, default=5)
    expiry_date = models.DateField(null=True, blank=True)

    emoji = models.CharField(max_length=10, default="🧴")
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name_en"]
        constraints = [
            models.UniqueConstraint(
                fields=["store", "name_en"],
                name="unique_product_name_per_shop"
            )
        ]

    def __str__(self):
        return self.name_en