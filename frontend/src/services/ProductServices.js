
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const PRODUCTS_URL = `${API_BASE_URL}/api/products`;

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

// Fetch all products for a shop
export const getProducts = async (shopId) => {
  const response = await fetch(`${PRODUCTS_URL}/?shop=${shopId}`);
  return handleResponse(response);
};

// Create a product
export const createProduct = async (productData, shopId) => {
  const response = await fetch(`${PRODUCTS_URL}/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...productData,
      shop_id: shopId,
    }),
  });

  return handleResponse(response);
};

// Update a product
export const updateProduct = async (productId, productData) => {
  const response = await fetch(`${PRODUCTS_URL}/${productId}/`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(productData),
  });

  return handleResponse(response);
};
