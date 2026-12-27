import { apiRequest } from "../../lib/apiClient";

export const tasksApi = {
  listTasks: ({ filter = "all", priority = "", category = "", search = "" } = {}) => {
    const params = new URLSearchParams();
    if (filter) params.set("filter", filter);
    if (priority) params.set("priority", priority);
    if (category) params.set("category", category);
    if (search) params.set("search", search);
    const qs = params.toString();
    return apiRequest(`/tasks${qs ? `?${qs}` : ""}`, { method: "GET" });
  },
  createTask: (payload) =>
    apiRequest("/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTask: (taskId, payload) =>
    apiRequest(`/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteTask: (taskId) =>
    apiRequest(`/tasks/${taskId}`, { method: "DELETE" }),
};
