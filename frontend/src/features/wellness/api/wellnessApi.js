import { apiRequest } from "../../../lib/apiClient";

export const wellnessApi = {
  // Water
  getWater: (date) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return apiRequest(`/wellness/water${qs}`, { method: "GET" });
  },
  addWater: (payload) =>
    apiRequest("/wellness/water", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateWater: (entryId, payload) =>
    apiRequest(`/wellness/water/${entryId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteWater: (entryId) =>
    apiRequest(`/wellness/water/${entryId}`, { method: "DELETE" }),
  migrateWater: (payload) =>
    apiRequest("/wellness/water/migrate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Mood Journal
  listMoods: ({ start, end }) => {
    const params = new URLSearchParams({ start, end });
    return apiRequest(`/wellness/moods?${params.toString()}`, { method: "GET" });
  },
  upsertMood: (logDate, payload) =>
    apiRequest(`/wellness/moods/${encodeURIComponent(logDate)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteMood: (logDate) =>
    apiRequest(`/wellness/moods/${encodeURIComponent(logDate)}`, {
      method: "DELETE",
    }),

  // Breathing
  listBreathing: ({ start, end }) => {
    const params = new URLSearchParams({ start, end });
    return apiRequest(`/wellness/breathing?${params.toString()}`, {
      method: "GET",
    });
  },
  createBreathing: (payload) =>
    apiRequest("/wellness/breathing", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteBreathing: (sessionId) =>
    apiRequest(`/wellness/breathing/${sessionId}`, { method: "DELETE" }),

  // Unified Summary
  getSummary: ({ date, days = 7 } = {}) => {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (days) params.set("days", String(days));
    return apiRequest(`/wellness/summary?${params.toString()}`, {
      method: "GET",
    });
  },

  // Sleep Tracking (private; separate from breathing & dashboard summary)
  listSleep: ({ start, end, days = 7 } = {}) => {
    const params = new URLSearchParams();
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    if (days) params.set("days", String(days));
    return apiRequest(`/wellness/sleep?${params.toString()}`, {
      method: "GET",
    });
  },
  getSleepSummary: ({ date, days = 7 } = {}) => {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (days) params.set("days", String(days));
    return apiRequest(`/wellness/sleep/summary?${params.toString()}`, {
      method: "GET",
    });
  },
  createSleep: (payload) =>
    apiRequest("/wellness/sleep", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSleep: (sleepId, payload) =>
    apiRequest(`/wellness/sleep/${sleepId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteSleep: (sleepId) =>
    apiRequest(`/wellness/sleep/${sleepId}`, { method: "DELETE" }),
};
