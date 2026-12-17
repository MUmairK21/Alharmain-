
from django.contrib import admin
from .models import User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
        'role',
        'failed_attempts',
        'locked_until',
        'is_active',
    )

    list_filter = ('role', 'is_active')

    search_fields = ('name',)

    ordering = ('id',)

    readonly_fields = ('pin_hash',)
