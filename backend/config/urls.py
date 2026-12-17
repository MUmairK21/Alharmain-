from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('apps.accounts.urls')),
    path('api/', include('apps.catalog.urls')),
    path("api/", include("apps.stock.urls")),
    path("api/", include("apps.customers.urls")),
    path("api/", include("apps.sales.urls")),
    path("api/", include("apps.suppliers.urls")),
    path("api/", include("apps.system.urls")),
    path("api/dashboard/", include("apps.dashboard.urls")),
]