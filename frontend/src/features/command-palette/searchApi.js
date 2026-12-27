import { apiRequest } from "../../lib/apiClient.js";

export const searchApi = {
  search({ query, limit = 5, signal } = {}) {
    const params = new URLSearchParams();
    params.set("q", query);
    params.set("limit", String(limit));
    return apiRequest(`/search?${params.toString()}`, {
      method: "GET",
      signal,
    });
  },
};
