
from django.urls import path

from .views import (
    CustomerListCreateView,
    CustomerLedgerView,
    CustomerPaymentView,
)


urlpatterns = [
    path("customers/",CustomerListCreateView.as_view(),name="customers"),
    path("customers/<int:customer_id>/ledger/",CustomerLedgerView.as_view(),name="customer-ledger"),
    path("customers/<int:customer_id>/payments/",CustomerPaymentView.as_view(),name="customer-payment"),
]
