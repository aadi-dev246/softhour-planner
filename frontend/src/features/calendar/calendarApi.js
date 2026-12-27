import { apiRequest } from "../../lib/apiClient";

export const calendarApi = {
  listEvents: ({ start, end }) => {
    const params = new URLSearchParams({ start, end });
    return apiRequest(`/calendar/events?${params.toString()}`, { method: "GET" });
  },
  getMasterEvent: (eventId) =>
    apiRequest(`/calendar/events/${encodeURIComponent(eventId)}`, { method: "GET" }),
  createEvent: (payload) =>
    apiRequest("/calendar/events", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateEvent: (eventId, payload) =>
    apiRequest(`/calendar/events/${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteEvent: (eventId, options = {}) => {
    const { scope, occurrenceDate } = options || {};
    if (scope) {
      const params = new URLSearchParams({ scope });
      if (occurrenceDate) {
        params.set("occurrence_date", occurrenceDate);
      }
      return apiRequest(`/calendar/events/${encodeURIComponent(eventId)}?${params.toString()}`, {
        method: "DELETE",
      });
    }
    return apiRequest(`/calendar/events/${encodeURIComponent(eventId)}`, { method: "DELETE" });
  },
};
