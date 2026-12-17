
from django.urls import path

from .views import (
    SupplierListCreateView,
    SupplierDetailView,
    SupplierLedgerView,
    SupplierPaymentListView,
    SupplierPayView,
    PurchaseListCreateView,
)

urlpatterns = [
    path("suppliers/", SupplierListCreateView.as_view()),
    path("suppliers/<int:supplier_id>/", SupplierDetailView.as_view()),
    path("suppliers/<int:supplier_id>/ledger/", SupplierLedgerView.as_view()),
    path("suppliers/<int:supplier_id>/pay/", SupplierPayView.as_view()),
    path("supplier-payments/", SupplierPaymentListView.as_view()),
    path("purchases/", PurchaseListCreateView.as_view()),
]
