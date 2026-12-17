
from django.urls import path

from .views import (
    StockOverviewView,
    StockAdjustmentView,
    StockTransferView,
    LowStockView,
    ExpiringStockView,
    DamagedStockView,
    StockMovementListView,
    StockBatchListView,
    StockBatchNextNumberView,
    StockBatchPriceUpdateView,
)

urlpatterns = [
    path("stock/overview/", StockOverviewView.as_view()),
    path("stock/adjust/", StockAdjustmentView.as_view()),
    path("stock/transfer/", StockTransferView.as_view()),
    path("stock/low/", LowStockView.as_view()),
    path("stock/expiring/", ExpiringStockView.as_view()),
    path("stock/damage/", DamagedStockView.as_view()),
    path("stock/movements/", StockMovementListView.as_view()),

    # Available batches for POS batch selection
    path("stock/batches/", StockBatchListView.as_view()),
    path("stock/batches/next-number/", StockBatchNextNumberView.as_view()),
    path("stock/batches/<int:batch_id>/prices/", StockBatchPriceUpdateView.as_view()),
]
