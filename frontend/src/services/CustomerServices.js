
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const CUSTOMER_URL = `${API_BASE_URL}/api/customers`;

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

// Get all customers
export const getCustomers = async (shopId) => {
  const response = await fetch(
    `${CUSTOMER_URL}/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Add a new customer
export const addCustomer = async (
  shopId,
  name,
  phone,
  limit
) => {
  const response = await fetch(`${CUSTOMER_URL}/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      shop_id: shopId,
      name,
      phone,
      limit,
    }),
  });

  return handleResponse(response);
};

// Get a customer's ledger
export const getCustomerLedger = async (shopId, customerId) => {
  const response = await fetch(
    `${CUSTOMER_URL}/${customerId}/ledger/?shop=${shopId}`
  );

  return handleResponse(response);
};

// Collect payment from a customer
export const collectCustomerPayment = async (
  shopId,
  customerId,
  amount,
  reference = "",
  notes = ""
) => {
  const response = await fetch(
    `${CUSTOMER_URL}/${customerId}/payments/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        shop_id: shopId,
        amount,
        reference,
        notes,
      }),
    }
  );

  return handleResponse(response);
};
