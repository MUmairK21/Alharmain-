
from django.db import models
from django.db.models import Q
from django.contrib.auth.hashers import make_password, check_password
from django.utils import timezone
from datetime import timedelta
import re
import secrets


class Shop(models.Model):

    name = models.CharField(max_length=150)
    phone_number = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class User(models.Model):

    ROLE_CHOICES = [
        ('Owner', 'Owner'),
        ('Staff', 'Staff'),
    ]

    shop = models.ForeignKey(
        Shop,
        on_delete=models.CASCADE,
        related_name='users'
    )

    name = models.CharField(max_length=100)
    phone_number = models.CharField(max_length=20)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES)

    pin_hash = models.CharField(max_length=128)

    recovery_code_hash = models.CharField(max_length=128, blank=True, default="")
    recovery_failed_attempts = models.PositiveIntegerField(default=0)
    recovery_locked_until = models.DateTimeField(null=True, blank=True)

    failed_attempts = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['shop'],
                condition=Q(role='Owner'),
                name='one_owner_per_shop'
            )
        ]

    @property
    def is_authenticated(self):
        return True

    @property
    def is_anonymous(self):
        return False

    def set_pin(self, pin):
        if not re.fullmatch(r'\d{4,6}', str(pin)):
            raise ValueError("PIN must contain 4 to 6 digits.")
        self.pin_hash = make_password(str(pin))

    def check_pin(self, pin):
        return check_password(str(pin), self.pin_hash)

    def generate_recovery_code(self):
        alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        code = "".join(secrets.choice(alphabet) for _ in range(16))
        self.recovery_code_hash = make_password(code)
        self.recovery_failed_attempts = 0
        self.recovery_locked_until = None
        return "-".join(code[i:i + 4] for i in range(0, 16, 4))

    def check_recovery_code(self, code):
        return bool(self.recovery_code_hash) and check_password(
            str(code).replace("-", "").replace(" ", "").upper(),
            self.recovery_code_hash
        )

    def is_recovery_locked(self):
        if self.recovery_locked_until and timezone.now() < self.recovery_locked_until:
            return True

        if self.recovery_locked_until and timezone.now() >= self.recovery_locked_until:
            self.recovery_failed_attempts = 0
            self.recovery_locked_until = None
            self.save(update_fields=[
                "recovery_failed_attempts",
                "recovery_locked_until"
            ])

        return False

    def register_recovery_failure(self):
        self.recovery_failed_attempts += 1

        if self.recovery_failed_attempts >= 5:
            self.recovery_failed_attempts = 0
            self.recovery_locked_until = timezone.now() + timedelta(minutes=5)

        self.save(update_fields=[
            "recovery_failed_attempts",
            "recovery_locked_until"
        ])

    def is_locked(self):
        if self.locked_until and timezone.now() < self.locked_until:
            return True

        if self.locked_until and timezone.now() >= self.locked_until:
            self.reset_attempts()

        return False

    def register_failed_attempt(self):
        self.failed_attempts += 1

        if self.failed_attempts >= 5:
            self.locked_until = timezone.now() + timedelta(minutes=1)
            self.failed_attempts = 0

        self.save()

    def reset_attempts(self):
        self.failed_attempts = 0
        self.locked_until = None
        self.save()

    def __str__(self):
        return f"{self.name} ({self.role})"
