
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const SALES_URL = `${API_BASE_URL}/api/sales`;
const RETURNS_URL = `${API_BASE_URL}/api/returns`;

const handleResponse = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMessage = Object.values(data)
      .flat()
      .find((value) => typeof value === "string");

    throw new Error(
      errorMessage ||
        data.message ||
        "Something went wrong. Please try again."
    );
  }

  return data;
};

// Get all sales
export const getSales = async (shopId) => {
  const response = await fetch(`${SALES_URL}/?shop=${shopId}`);
  return handleResponse(response);
};

// Create a sale
export const createSale = async (saleData) => {
  const response = await fetch(`${SALES_URL}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(saleData),
  });

  return handleResponse(response);
};

// Get sale details
export const getSaleDetails = async (saleId, shopId) => {
  const response = await fetch(
    `${SALES_URL}/${saleId}/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Get next bill number
export const getNextBillNumber = async (shopId) => {
  const response = await fetch(
    `${SALES_URL}/next-bill/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Get sales available for returns
export const getReturns = async (shopId) => {
  const response = await fetch(
    `${RETURNS_URL}/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Create a return
export const createReturn = async (returnData) => {
  const response = await fetch(`${RETURNS_URL}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(returnData),
  });

  return handleResponse(response);
};

// Get return details
export const getReturnDetails = async (returnId, shopId) => {
  const response = await fetch(
    `${RETURNS_URL}/${returnId}/?shop=${shopId}`
  );

  return handleResponse(response);
};
