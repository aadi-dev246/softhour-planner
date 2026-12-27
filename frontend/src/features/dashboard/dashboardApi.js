import { apiRequest } from "../../lib/apiClient";

export const dashboardApi = {
  getSummary: (date) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return apiRequest(`/dashboard/summary${qs}`, { method: "GET" });
  },
};
