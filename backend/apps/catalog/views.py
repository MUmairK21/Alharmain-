
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.db import transaction

from apps.accounts.models import Shop
from .models import Product
from .serializers import ProductSerializer


class ProductListCreateView(APIView):

    def get(self, request):
        shop_id = request.query_params.get('shop')

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        products = Product.objects.filter(
            store_id=shop_id,
            is_active=True
        )

        serializer = ProductSerializer(products, many=True)

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )

    @transaction.atomic
    def post(self, request):
        data = request.data.copy()

        shop_id = data.pop('shop_id', None)

        if not shop_id:
            return Response(
                {"message": "Shop ID is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            shop = Shop.objects.get(id=shop_id)
        except Shop.DoesNotExist:
            return Response(
                {"message": "Shop not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ProductSerializer(data=data)

        if serializer.is_valid():
            product = serializer.save(store=shop)

            from apps.stock.services import create_opening_batches
            create_opening_batches(product)

            return Response(
                {
                    "message": "Product created successfully.",
                    "product": serializer.data
                },
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


class ProductDetailView(APIView):

    def get_product(self, pk):
        try:
            return Product.objects.get(
                pk=pk,
                is_active=True
            )
        except Product.DoesNotExist:
            return None

    def get(self, request, pk):
        product = self.get_product(pk)

        if not product:
            return Response(
                {"message": "Product not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ProductSerializer(product)

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )

    def put(self, request, pk):
        product = self.get_product(pk)

        if not product:
            return Response(
                {"message": "Product not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ProductSerializer(
            product,
            data=request.data
        )

        if serializer.is_valid():
            serializer.save()

            return Response(
                {
                    "message": "Product updated successfully.",
                    "product": serializer.data
                },
                status=status.HTTP_200_OK
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def patch(self, request, pk):
        product = self.get_product(pk)

        if not product:
            return Response(
                {"message": "Product not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ProductSerializer(
            product,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():
            serializer.save()

            return Response(
                {
                    "message": "Product updated successfully.",
                    "product": serializer.data
                },
                status=status.HTTP_200_OK
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def delete(self, request, pk):
        product = self.get_product(pk)

        if not product:
            return Response(
                {"message": "Product not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        product.is_active = False
        product.save()

        return Response(
            {"message": "Product deleted successfully."},
            status=status.HTTP_200_OK
        )
