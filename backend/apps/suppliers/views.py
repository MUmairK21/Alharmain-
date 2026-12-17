
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import ValidationError
from django.shortcuts import get_object_or_404

from .models import (
    Supplier,
    Purchase,
    SupplierPayment,
)
from .serializers import (
    SupplierSerializer,
    PurchaseSerializer,
    PurchaseCreateSerializer,
    SupplierPaymentSerializer,
    SupplierPaymentCreateSerializer,
    SupplierLedgerSerializer,
)
from .services import create_purchase, create_supplier_payment


def get_shop_id(request):
    shop_id = (
        request.query_params.get("shop")
        or request.query_params.get("shop_id")
        or request.data.get("shop_id")
    )

    if not shop_id:
        raise ValidationError({"shop_id": "This field is required."})

    try:
        return int(shop_id)
    except (TypeError, ValueError):
        raise ValidationError({"shop_id": "A valid shop ID is required."})



class SupplierListCreateView(APIView):

    def get(self, request):
        shop_id = get_shop_id(request)

        suppliers = Supplier.objects.filter(
            shop_id=shop_id
        ).order_by("name")

        return Response(SupplierSerializer(suppliers, many=True).data)

    def post(self, request):
        shop_id = get_shop_id(request)

        serializer = SupplierSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        supplier = serializer.save(shop_id=shop_id)

        return Response(
            SupplierSerializer(supplier).data,
            status=status.HTTP_201_CREATED
        )


class SupplierDetailView(APIView):

    def get_object(self, supplier_id, shop_id):
        return get_object_or_404(
            Supplier,
            id=supplier_id,
            shop_id=shop_id
        )

    def get(self, request, supplier_id):
        shop_id = get_shop_id(request)
        supplier = self.get_object(supplier_id, shop_id)

        return Response(SupplierSerializer(supplier).data)

    def patch(self, request, supplier_id):
        shop_id = get_shop_id(request)
        supplier = self.get_object(supplier_id, shop_id)

        serializer = SupplierSerializer(
            supplier,
            data=request.data,
            partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data)


class SupplierLedgerView(APIView):

    def get(self, request, supplier_id):
        shop_id = get_shop_id(request)

        supplier = get_object_or_404(
            Supplier,
            id=supplier_id,
            shop_id=shop_id
        )

        entries = supplier.ledger_entries.select_related(
            "purchase",
            "payment"
        ).all()

        return Response({
            "supplier": SupplierSerializer(supplier).data,
            "ledger": SupplierLedgerSerializer(entries, many=True).data
        })


class SupplierPaymentListView(APIView):

    def get(self, request):
        shop_id = get_shop_id(request)

        payments = SupplierPayment.objects.filter(
            shop_id=shop_id
        ).select_related("supplier")

        return Response(
            SupplierPaymentSerializer(payments, many=True).data
        )


class SupplierPayView(APIView):

    def post(self, request, supplier_id):
        serializer = SupplierPaymentCreateSerializer(data={
            **request.data,
            "shop_id": get_shop_id(request)
        })
        serializer.is_valid(raise_exception=True)

        payment = create_supplier_payment(
            supplier_id=supplier_id,
            shop_id=serializer.validated_data["shop_id"],
            data=serializer.validated_data
        )

        return Response(
            SupplierPaymentSerializer(payment).data,
            status=status.HTTP_201_CREATED
        )


class PurchaseListCreateView(APIView):

    def get(self, request):
        shop_id = get_shop_id(request)

        purchases = Purchase.objects.filter(
            shop_id=shop_id
        ).select_related(
            "supplier"
        ).prefetch_related(
            "items__product"
        )

        return Response(
            PurchaseSerializer(purchases, many=True).data
        )

    def post(self, request):
        serializer = PurchaseCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        purchase = create_purchase(serializer.validated_data)

        purchase = Purchase.objects.select_related(
            "supplier"
        ).prefetch_related(
            "items__product"
        ).get(id=purchase.id)

        return Response(
            PurchaseSerializer(purchase).data,
            status=status.HTTP_201_CREATED
        )
