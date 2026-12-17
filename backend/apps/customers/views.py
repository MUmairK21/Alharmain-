
from decimal import Decimal

from django.db.models import Sum
from django.shortcuts import get_object_or_404

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from apps.accounts.models import Shop

from .models import Customer, CustomerLedger
from .serializers import (
    CustomerSerializer,
    CustomerLedgerSerializer,
    CustomerPaymentSerializer,
)
from .services import (
    get_customer_balance,
    record_customer_payment,
)


class CustomerListCreateView(APIView):

    def get(self, request):
        shop_id = request.query_params.get("shop")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        customers = Customer.objects.filter(
            store_id=shop_id
        ).order_by("-created_at")

        # Attach each customer's current ledger balance.
        for customer in customers:
            customer.balance = get_customer_balance(customer)

        serializer = CustomerSerializer(
            customers,
            many=True
        )

        return Response(serializer.data)

    def post(self, request):
        shop_id = request.data.get("shop_id")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        shop = get_object_or_404(
            Shop,
            pk=shop_id
        )

        serializer = CustomerSerializer(
            data=request.data
        )

        if serializer.is_valid():
            customer = serializer.save(
                store=shop
            )

            customer.balance = get_customer_balance(customer)

            return Response(
                CustomerSerializer(customer).data,
                status=status.HTTP_201_CREATED,
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )


class CustomerLedgerView(APIView):

    def get(self, request, customer_id):
        shop_id = request.query_params.get("shop")

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        customer = get_object_or_404(
            Customer,
            pk=customer_id,
            store_id=shop_id,
        )

        ledger_entries = CustomerLedger.objects.filter(
            customer=customer
        ).order_by("-created_at")

        balance = get_customer_balance(customer)

        return Response({
            "customer": CustomerSerializer(
                customer
            ).data,
            "balance": str(balance),
            "ledger": CustomerLedgerSerializer(
                ledger_entries,
                many=True
            ).data,
        })


class CustomerPaymentView(APIView):

    def post(self, request, customer_id):
        shop_id = request.data.get(
            "shop_id",
            request.query_params.get("shop"),
        )

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        customer = get_object_or_404(
            Customer,
            pk=customer_id,
            store_id=shop_id,
        )

        serializer = CustomerPaymentSerializer(
            data=request.data
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            payment = record_customer_payment(
                customer_id=customer.id,
                payment_amount=serializer.validated_data["amount"],
                reference=serializer.validated_data.get(
                    "reference",
                    ""
                ),
                notes=serializer.validated_data.get(
                    "notes",
                    ""
                ),
            )

            return Response({
                "message": "Customer payment recorded successfully.",
                "payment": CustomerLedgerSerializer(payment).data,
                "remaining_balance": str(
                    get_customer_balance(customer)
                ),
            }, status=status.HTTP_201_CREATED)

        except ValueError as error:
            return Response(
                {"message": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
