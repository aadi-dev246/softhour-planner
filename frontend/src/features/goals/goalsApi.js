import { apiRequest } from "../../lib/apiClient";

export const goalsApi = {
  getSummary: () => apiRequest("/goals/summary", { method: "GET" }),

  listGoals: ({
    status,
    horizon,
    category,
    q,
    includeArchived = false,
    archivedOnly = false,
    sort = "updated_desc",
    page = 1,
    pageSize = 20,
  } = {}) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (horizon) params.set("horizon", horizon);
    if (category && category.trim()) params.set("category", category.trim());
    if (q && q.trim()) params.set("q", q.trim());
    if (includeArchived) params.set("include_archived", "true");
    if (archivedOnly) params.set("archived_only", "true");
    if (sort) params.set("sort", sort);
    params.set("page", String(page));
    params.set("page_size", String(pageSize));
    return apiRequest(`/goals?${params.toString()}`, { method: "GET" });
  },

  createGoal: (payload) =>
    apiRequest("/goals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getGoal: (goalId) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}`, { method: "GET" }),

  updateGoal: (goalId, payload) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteGoal: (goalId) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}`, { method: "DELETE" }),

  completeGoal: (goalId) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}/complete`, {
      method: "POST",
    }),

  reopenGoal: (goalId) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}/reopen`, {
      method: "POST",
    }),

  archiveGoal: (goalId) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}/archive`, {
      method: "POST",
    }),

  restoreGoal: (goalId) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}/restore`, {
      method: "POST",
    }),

  createMilestone: (goalId, payload) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}/milestones`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateMilestone: (goalId, milestoneId, payload) =>
    apiRequest(
      `/goals/${encodeURIComponent(goalId)}/milestones/${encodeURIComponent(milestoneId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),

  deleteMilestone: (goalId, milestoneId) =>
    apiRequest(
      `/goals/${encodeURIComponent(goalId)}/milestones/${encodeURIComponent(milestoneId)}`,
      { method: "DELETE" }
    ),

  reorderMilestones: (goalId, milestoneIds) =>
    apiRequest(`/goals/${encodeURIComponent(goalId)}/milestones/reorder`, {
      method: "PATCH",
      body: JSON.stringify({ milestone_ids: milestoneIds }),
    }),

  listVisionBoard: ({ goalId, themeGroup, sort = "position_asc" } = {}) => {
    const params = new URLSearchParams();
    if (goalId) params.set("goal_id", String(goalId));
    if (themeGroup && themeGroup.trim()) params.set("theme_group", themeGroup.trim());
    if (sort) params.set("sort", sort);
    const qs = params.toString();
    return apiRequest(qs ? `/vision-board?${qs}` : "/vision-board", {
      method: "GET",
    });
  },

  createVisionItem: (payload) =>
    apiRequest("/vision-board", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateVisionItem: (itemId, payload) =>
    apiRequest(`/vision-board/${encodeURIComponent(itemId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteVisionItem: (itemId) =>
    apiRequest(`/vision-board/${encodeURIComponent(itemId)}`, {
      method: "DELETE",
    }),

  reorderVisionItems: (itemIds) =>
    apiRequest("/vision-board/reorder", {
      method: "PATCH",
      body: JSON.stringify({ item_ids: itemIds }),
    }),
};
