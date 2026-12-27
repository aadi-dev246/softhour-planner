const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL?.replace(/\/$/, "") || "/api/v1";

const CSRF_COOKIE_NAME = "softhour_csrf_token";

// Access token is kept strictly in memory (never localStorage or sessionStorage).
let accessToken = null;
let refreshPromise = null;
let onUnauthorizedCallback = null;

export class ApiError extends Error {
  constructor(message, { status, code = "API_ERROR", details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setAccessToken(token) {
  accessToken = token || null;
}

export function clearAccessToken() {
  accessToken = null;
}

export function registerUnauthorizedHandler(handler) {
  onUnauthorizedCallback = handler;
}

function getCookie(name) {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

async function parseErrorResponse(response) {
  let payload = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }
  const err = payload?.error;
  return new ApiError(
    err?.message || `Request failed with status ${response.status}`,
    {
      status: response.status,
      code: err?.code || "HTTP_ERROR",
      details: err?.details || null,
    }
  );
}

export function normalizeNetworkError(err) {
  if (err?.name === "AbortError") {
    return err;
  }
  if (err instanceof ApiError) {
    return err;
  }
  const isOffline =
    typeof navigator !== "undefined" && navigator.onLine === false;
  return new ApiError(
    isOffline
      ? "You're offline. Unable to reach Softhour Planner until you reconnect."
      : "Unable to reach Softhour Planner right now. Check your internet connection and try again.",
    {
      status: 0,
      code: isOffline ? "OFFLINE_ERROR" : "NETWORK_ERROR",
      details: { offline: isOffline },
    }
  );
}

export async function refreshSession() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const csrfToken = getCookie(CSRF_COOKIE_NAME);
    const headers = { "Content-Type": "application/json" };
    if (csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }

    let response;
    try {
      response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers,
      });
    } catch (err) {
      throw normalizeNetworkError(err);
    }

    if (!response.ok) {
      clearAccessToken();
      throw await parseErrorResponse(response);
    }

    const data = await response.json();
    setAccessToken(data.access_token);
    return data;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function apiRequest(path, options = {}) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;
  const {
    withAuth = true,
    withCredentials = false,
    _retry = false,
    headers: customHeaders = {},
    ...fetchOptions
  } = options;

  const headers = {
    "Content-Type": "application/json",
    ...customHeaders,
  };

  if (withAuth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      credentials: withCredentials ? "include" : "same-origin",
      headers,
    });
  } catch (err) {
    throw normalizeNetworkError(err);
  }

  if (response.status === 401 && withAuth && !_retry) {
    try {
      await refreshSession();
      return apiRequest(normalizedPath, {
        ...options,
        _retry: true,
      });
    } catch (refreshError) {
      clearAccessToken();
      onUnauthorizedCallback?.();
      throw refreshError;
    }
  }

  if (response.status === 204) {
    return null;
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }
  return null;
}

export async function apiDownload(path, options = {}) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;
  const {
    withAuth = true,
    withCredentials = false,
    _retry = false,
    headers: customHeaders = {},
    ...fetchOptions
  } = options;

  const headers = { ...customHeaders };
  if (withAuth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      credentials: withCredentials ? "include" : "same-origin",
      headers,
    });
  } catch (err) {
    throw normalizeNetworkError(err);
  }

  if (response.status === 401 && withAuth && !_retry) {
    try {
      await refreshSession();
      return apiDownload(normalizedPath, {
        ...options,
        _retry: true,
      });
    } catch (refreshError) {
      clearAccessToken();
      onUnauthorizedCallback?.();
      throw refreshError;
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const blob = await response.blob();
  return {
    blob,
    contentDisposition: response.headers.get("content-disposition") || "",
    contentType: response.headers.get("content-type") || "",
  };
}

export const authApi = {
  register: (payload) =>
    apiRequest("/auth/register", {
      method: "POST",
      withAuth: false,
      withCredentials: true,
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    apiRequest("/auth/login", {
      method: "POST",
      withAuth: false,
      withCredentials: true,
      body: JSON.stringify(payload),
    }),
  refresh: () => refreshSession(),
  logout: () => {
    const csrfToken = getCookie(CSRF_COOKIE_NAME);
    return apiRequest("/auth/logout", {
      method: "POST",
      withAuth: false,
      withCredentials: true,
      headers: csrfToken ? { "X-CSRF-Token": csrfToken } : {},
    });
  },
  me: () => apiRequest("/auth/me", { method: "GET" }),
  changePassword: (payload) =>
    apiRequest("/auth/change-password", {
      method: "POST",
      withCredentials: true,
      body: JSON.stringify(payload),
    }),
  listSessions: () =>
    apiRequest("/auth/sessions", {
      method: "GET",
      withCredentials: true,
    }),
  revokeSession: (sessionId) =>
    apiRequest(`/auth/sessions/${sessionId}`, {
      method: "DELETE",
      withCredentials: true,
    }),
};

export function getHealth() {
  return apiRequest("/health", { method: "GET", withAuth: false });
}
