
from django.db import models


class Category(models.Model):
    shop = models.ForeignKey(
        "accounts.Shop",
        on_delete=models.CASCADE,
        related_name="categories"
    )

    name_en = models.CharField(max_length=150)
    name_ur = models.CharField(max_length=150, blank=True)

    sort_order = models.PositiveIntegerField(default=0)
    color = models.CharField(max_length=30, blank=True)

    class Meta:
        ordering = ["sort_order", "name_en"]
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "name_en"],
                name="unique_category_name_per_shop"
            )
        ]

    def __str__(self):
        return self.name_en


class Product(models.Model):
    shop = models.ForeignKey(
        "accounts.Shop",
        on_delete=models.CASCADE,
        related_name="products"
    )

    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="products"
    )

    name_en = models.CharField(max_length=200)
    name_ur = models.CharField(max_length=200, blank=True)

    barcode = models.CharField(
        max_length=100,
        blank=True,
        db_index=True
    )

    image = models.ImageField(
        upload_to="products/",
        null=True,
        blank=True
    )

    base_unit = models.CharField(
        max_length=50,
        default="piece"
    )

    sale_price = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    cost_price = models.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    min_stock = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        default=0
    )

    active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name_en"]
        indexes = [
            models.Index(fields=["shop", "active"]),
            models.Index(fields=["barcode"]),
        ]

    def __str__(self):
        return self.name_en
