
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const SUPPLIER_URL = `${API_BASE_URL}/api/suppliers`;
const SUPPLIER_PAYMENTS_URL = `${API_BASE_URL}/api/supplier-payments`;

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

// Get all suppliers
export const getSuppliers = async (shopId) => {
  const response = await fetch(
    `${SUPPLIER_URL}/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Add a new supplier
export const addSupplier = async (
  shopId,
  name,
  phone,
  address
) => {
  const response = await fetch(`${SUPPLIER_URL}/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      shop_id: shopId,
      name,
      phone,
      address,
    }),
  });

  return handleResponse(response);
};

// Get a supplier's ledger
export const getSupplierLedger = async (shopId, supplierId) => {
  const response = await fetch(
    `${SUPPLIER_URL}/${supplierId}/ledger/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Make a payment to a supplier
export const paySupplier = async (
  shopId,
  supplierId,
  amount,
  method,
  note = "",
  date
) => {
  const response = await fetch(
    `${SUPPLIER_URL}/${supplierId}/pay/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        shop_id: shopId,
        amount,
        method,
        note,
        date,
      }),
    }
  );

  return handleResponse(response);
};

// Get all supplier payments
export const getSupplierPayments = async (shopId) => {
  const response = await fetch(
    `${SUPPLIER_PAYMENTS_URL}/?shop=${shopId}`
  );

  return handleResponse(response);
};
