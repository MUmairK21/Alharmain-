
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const DASHBOARD_URL = `${API_BASE_URL}/api/dashboard/summary/`;

export const getDashboardSummary = async (accessToken) => {
  if (!accessToken) {
    throw new Error("Authentication token is missing.");
  }

  const response = await fetch(DASHBOARD_URL, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.detail || data.message || "Could not load dashboard statistics."
    );
  }

  return data;
};
