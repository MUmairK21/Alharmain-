const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const PURCHASE_URL = `${API_BASE_URL}/api/purchases`;

const handleResponse = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage = Object.values(data)
      .flat()
      .find((value) => typeof value === "string");

    throw new Error(
      errorMessage || data.message || "Something went wrong. Please try again."
    );
  }

  return data;
};

// Get all purchases
export const getPurchases = async (shopId) => {
  const response = await fetch(
    `${PURCHASE_URL}/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Add a new purchase
export const addPurchase = async (
  shopId,
  supplierId,
  productId,
  date,
  quantity,
  unitCost,
  salePrice,
  receivedTo,
  batchNo = "",
  expiryDate = null
) => {
  const response = await fetch(`${PURCHASE_URL}/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      shop_id: shopId,
      supplier_id: supplierId,
      product_id: productId,
      date,
      quantity,
      unit_cost: unitCost,
      sale_price: salePrice,
      received_to: receivedTo,
      expiry_date: expiryDate || null,
    }),
  });

  return handleResponse(response);
};

// Get purchases by supplier
export const getPurchasesBySupplier = async (
  shopId,
  supplierId
) => {
  const response = await fetch(
    `${PURCHASE_URL}/?shop=${shopId}&supplier_id=${supplierId}`
  );

  return handleResponse(response);
};