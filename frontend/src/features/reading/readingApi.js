import { apiRequest } from "../../lib/apiClient";

export const readingApi = {
  getSummary: () => apiRequest("/reading/summary", { method: "GET" }),

  listBooks: ({ status, q, sort, page = 1, pageSize = 20 } = {}) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (q && q.trim()) params.set("q", q.trim());
    if (sort) params.set("sort", sort);
    params.set("page", String(page));
    params.set("page_size", String(pageSize));
    return apiRequest(`/reading/books?${params.toString()}`, { method: "GET" });
  },

  createBook: (payload) =>
    apiRequest("/reading/books", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getBook: (bookId) =>
    apiRequest(`/reading/books/${encodeURIComponent(bookId)}`, { method: "GET" }),

  updateBook: (bookId, payload) =>
    apiRequest(`/reading/books/${encodeURIComponent(bookId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteBook: (bookId) =>
    apiRequest(`/reading/books/${encodeURIComponent(bookId)}`, { method: "DELETE" }),

  updateProgress: (bookId, payload) =>
    apiRequest(`/reading/books/${encodeURIComponent(bookId)}/progress`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  createQuote: (bookId, payload) =>
    apiRequest(`/reading/books/${encodeURIComponent(bookId)}/quotes`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteQuote: (bookId, quoteId) =>
    apiRequest(
      `/reading/books/${encodeURIComponent(bookId)}/quotes/${encodeURIComponent(quoteId)}`,
      { method: "DELETE" }
    ),
};
