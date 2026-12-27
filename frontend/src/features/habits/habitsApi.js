import { apiRequest } from "../../lib/apiClient";

export const habitsApi = {
  listHabits: ({ date, includeArchived = false } = {}) => {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (includeArchived) params.set("include_archived", "true");
    const qs = params.toString();
    return apiRequest(`/habits${qs ? `?${qs}` : ""}`, { method: "GET" });
  },
  createHabit: (payload) =>
    apiRequest("/habits", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateHabit: (habitId, payload) =>
    apiRequest(`/habits/${habitId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteHabit: (habitId) =>
    apiRequest(`/habits/${habitId}`, { method: "DELETE" }),
  setHabitLog: (habitId, payload) =>
    apiRequest(`/habits/${habitId}/log`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};
