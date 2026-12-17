
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const SETTINGS_URL = `${API_BASE_URL}/api/settings/`;
const CHANGE_PIN_URL = `${API_BASE_URL}/api/settings/change-pin/`;
const STAFF_URL = `${API_BASE_URL}/api/settings/staff/`;
const RECOVERY_CODE_URL = `${API_BASE_URL}/api/settings/recovery-code/`;

const getAuthHeaders = () => {
  const session = JSON.parse(
    localStorage.getItem("khushbo-mahal-session") || "null"
  );

  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session?.access}`,
  };
};

const handleResponse = async (response) => {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    const data = await response.json();

    if (!response.ok) {
      const errorMessage = Object.values(data)
        .flat()
        .find((value) => typeof value === "string");

      throw new Error(
        data.detail ||
        data.message ||
        errorMessage ||
        "Something went wrong."
      );
    }

    return data;
  }

  await response.text();

  if (!response.ok) {
    throw new Error(
      `Server error (${response.status}). The server returned HTML instead of JSON. Check the Django URL and backend logs.`
    );
  }

  throw new Error(
    "Unexpected server response. Expected JSON but received another format."
  );
};

const postJson = async (url, body) => {
  const response = await fetch(url, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(body),
  });

  return handleResponse(response);
};

export const getSettings = async () => {
  const response = await fetch(SETTINGS_URL, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  return handleResponse(response);
};

export const updateSettings = async (settingsData) => {
  const response = await fetch(SETTINGS_URL, {
    method: "PATCH",
    headers: getAuthHeaders(),
    body: JSON.stringify(settingsData),
  });

  return handleResponse(response);
};

export const changePin = async (currentPin, newPin) => {
  return postJson(CHANGE_PIN_URL, {
    current_pin: currentPin,
    new_pin: newPin,
  });
};

export const getStaff = async () => {
  const response = await fetch(STAFF_URL, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  return handleResponse(response);
};

export const createStaff = async (staffData) => {
  return postJson(STAFF_URL, staffData);
};

export const resetStaffPin = async (staffId, newPin) => {
  return postJson(`${STAFF_URL}${staffId}/reset-pin/`, {
    new_pin: newPin,
  });
};

export const generateRecoveryCode = async () => {
  return postJson(RECOVERY_CODE_URL, {});
};


export const deleteStaff = async (staffId) => {
  const response = await fetch(`${STAFF_URL}${staffId}/`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  return handleResponse(response);
};