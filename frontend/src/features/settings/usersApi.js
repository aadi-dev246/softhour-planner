import { apiRequest } from "../../lib/apiClient";

export const usersApi = {
  getMe: () => apiRequest("/users/me", { method: "GET" }),
  updateProfile: (payload) =>
    apiRequest("/users/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updatePreferences: (payload) =>
    apiRequest("/users/me/preferences", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
