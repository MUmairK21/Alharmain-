
from django.urls import path

from .views import (
    SaleListCreateView,
    SaleDetailView,
    NextBillNumberView,
    SaleReturnListCreateView,
    SaleReturnDetailView,
)

from .dashboard_views import DashboardSummaryView


urlpatterns = [
    path(
        "sales/next-bill/",
        NextBillNumberView.as_view(),
        name="next-bill-number",
    ),
    path(
        "sales/",
        SaleListCreateView.as_view(),
        name="sales-list-create",
    ),
    path(
        "sales/<int:pk>/",
        SaleDetailView.as_view(),
        name="sale-detail",
    ),
    path(
        "returns/",
        SaleReturnListCreateView.as_view(),
        name="returns-list-create",
    ),
    path(
        "returns/<int:pk>/",
        SaleReturnDetailView.as_view(),
        name="return-detail",
    ),
]
