
import uuid

from django.db import models
from django.contrib.auth.hashers import make_password, check_password
from django.utils import timezone
from datetime import timedelta


class Setting(models.Model):
    LANGUAGE_CHOICES = [
        ("en", "English"),
        ("ur", "Urdu"),
    ]

    DIGITS_CHOICES = [
        ("western", "Western"),
        ("urdu", "Urdu"),
    ]

    shop = models.OneToOneField(
        "accounts.Shop",
        on_delete=models.CASCADE,
        related_name="settings"
    )

    address = models.TextField(blank=True, default="")
    receipt_footer = models.CharField(max_length=255, blank=True, default="")
    language = models.CharField(max_length=2, choices=LANGUAGE_CHOICES, default="ur")
    digits = models.CharField(max_length=10, choices=DIGITS_CHOICES, default="western")
    expiry_warning_days = models.PositiveIntegerField(default=60)
    allow_negative_stock = models.BooleanField(default=False)
    second_backup_folder = models.CharField(max_length=500, blank=True, default="")
    redis_url = models.CharField(max_length=500, blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Settings - {self.shop.name}"


class StaffRegistrationOTP(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    shop = models.ForeignKey(
        "accounts.Shop",
        on_delete=models.CASCADE,
        related_name="staff_registration_otps"
    )
    requested_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="staff_registration_otps"
    )

    name = models.CharField(max_length=100)
    phone_number = models.CharField(max_length=20)
    otp_hash = models.CharField(max_length=128)

    attempts = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    verified_at = models.DateTimeField(null=True, blank=True)
    consumed_at = models.DateTimeField(null=True, blank=True)

    def set_otp(self, otp):
        self.otp_hash = make_password(str(otp))

    def check_otp(self, otp):
        return check_password(str(otp), self.otp_hash)

    def is_expired(self):
        return timezone.now() > self.expires_at

    def __str__(self):
        return f"Staff OTP - {self.phone_number}"
