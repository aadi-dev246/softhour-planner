import { apiRequest } from "../../../lib/apiClient";

export const budgetApi = {
  getSummary: ({ year, month } = {}) => {
    const params = new URLSearchParams();
    if (year != null) params.set("year", String(year));
    if (month != null) params.set("month", String(month));
    const qs = params.toString();
    return apiRequest(`/budget/summary${qs ? `?${qs}` : ""}`, { method: "GET" });
  },

  getAnalytics: ({ year, month, months = 6 } = {}) => {
    const params = new URLSearchParams({ months: String(months) });
    if (year != null) params.set("year", String(year));
    if (month != null) params.set("month", String(month));
    return apiRequest(`/budget/analytics?${params.toString()}`, { method: "GET" });
  },

  listCategories: ({ type, includeArchived = false } = {}) => {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (includeArchived) params.set("include_archived", "true");
    const qs = params.toString();
    return apiRequest(`/budget/categories${qs ? `?${qs}` : ""}`, { method: "GET" });
  },

  createCategory: (payload) =>
    apiRequest("/budget/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCategory: (categoryId, payload) =>
    apiRequest(`/budget/categories/${categoryId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteCategory: (categoryId, reassignToCategoryId) => {
    const qs = reassignToCategoryId
      ? `?reassign_to_category_id=${encodeURIComponent(String(reassignToCategoryId))}`
      : "";
    return apiRequest(`/budget/categories/${categoryId}${qs}`, {
      method: "DELETE",
    });
  },

  listTransactions: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== "") {
        params.set(key, String(val));
      }
    });
    const qs = params.toString();
    return apiRequest(`/budget/transactions${qs ? `?${qs}` : ""}`, { method: "GET" });
  },

  createTransaction: (payload) =>
    apiRequest("/budget/transactions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateTransaction: (transactionId, payload) =>
    apiRequest(`/budget/transactions/${transactionId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteTransaction: (transactionId) =>
    apiRequest(`/budget/transactions/${transactionId}`, {
      method: "DELETE",
    }),

  getMonthlyBudget: ({ year, month }) => {
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    return apiRequest(`/budget/monthly?${params.toString()}`, { method: "GET" });
  },

  upsertMonthlyBudget: (year, month, payload) =>
    apiRequest(`/budget/monthly/${year}/${month}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listSavingsGoals: () => apiRequest("/budget/savings-goals", { method: "GET" }),

  createSavingsGoal: (payload) =>
    apiRequest("/budget/savings-goals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateSavingsGoal: (goalId, payload) =>
    apiRequest(`/budget/savings-goals/${goalId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteSavingsGoal: (goalId) =>
    apiRequest(`/budget/savings-goals/${goalId}`, {
      method: "DELETE",
    }),

  listContributions: (goalId) =>
    apiRequest(`/budget/savings-goals/${goalId}/contributions`, { method: "GET" }),

  createContribution: (goalId, payload) =>
    apiRequest(`/budget/savings-goals/${goalId}/contributions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateContribution: (goalId, contributionId, payload) =>
    apiRequest(`/budget/savings-goals/${goalId}/contributions/${contributionId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteContribution: (goalId, contributionId) =>
    apiRequest(`/budget/savings-goals/${goalId}/contributions/${contributionId}`, {
      method: "DELETE",
    }),
};
