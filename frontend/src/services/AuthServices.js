
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const AUTH_URL = `${API_BASE_URL}/api/auth`;

const handleResponse = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const findError = (value) => {
      if (typeof value === "string") return value;

      if (Array.isArray(value)) {
        for (const item of value) {
          const message = findError(item);
          if (message) return message;
        }
      }

      if (value && typeof value === "object") {
        if (typeof value.message === "string") return value.message;
        if (typeof value.detail === "string") return value.detail;

        for (const item of Object.values(value)) {
          const message = findError(item);
          if (message) return message;
        }
      }

      return null;
    };

    throw new Error(
      findError(data) || "Something went wrong. Please try again."
    );
  }

  return data;
};

// Check whether a shop has already been registered
export const getRegistrationStatus = async () => {
  const response = await fetch(`${AUTH_URL}/registration-status/`);
  return handleResponse(response);
};

// Register a new shop using the offline registration code
export const registerShop = async (shopData) => {
  const response = await fetch(`${AUTH_URL}/register-shop/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(shopData),
  });

  return handleResponse(response);
};

// Fetch registered shop users
export const getLoginUsers = async () => {
  const response = await fetch(`${AUTH_URL}/users/`);
  return handleResponse(response);
};

// Login using user ID and PIN
export const loginUser = async (userId, pin) => {
  const response = await fetch(`${AUTH_URL}/login/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      user_id: userId,
      pin: pin,
    }),
  });

  return handleResponse(response);
};

// Reset forgotten PIN using phone number and recovery code
export const forgotPin = async (phoneNumber, recoveryCode, newPin) => {
  const response = await fetch(`${AUTH_URL}/forgot-pin/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      phone_number: phoneNumber,
      recovery_code: recoveryCode,
      new_pin: newPin,
    }),
  });

  return handleResponse(response);
};
