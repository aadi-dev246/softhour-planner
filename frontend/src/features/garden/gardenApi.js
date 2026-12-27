import { apiRequest } from "../../lib/apiClient";

export const gardenApi = {
  getGarden: () => apiRequest("/garden", { method: "GET" }),
  shakeTree: () => apiRequest("/garden/shake", { method: "POST" }),
  updatePreferences: (payload) =>
    apiRequest("/garden/preferences", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateItemPlacement: (itemId, payload) =>
    apiRequest(`/garden/items/${encodeURIComponent(itemId)}/placement`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
