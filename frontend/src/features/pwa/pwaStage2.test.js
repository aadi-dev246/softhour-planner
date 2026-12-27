import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, apiRequest, normalizeNetworkError } from "../../lib/apiClient.js";
import { createPwaUpdateStore } from "./pwaUpdateStore.js";
import { getInitialOnlineStatus } from "./useOnlineStatus.js";
import { detectInstallEnvironment } from "./usePwaInstall.js";

test("normalizeNetworkError distinguishes offline, network, HTTP ApiError, and AbortError", () => {
  const abortErr = new DOMException("Aborted", "AbortError");
  assert.equal(normalizeNetworkError(abortErr), abortErr);

  const httpErr = new ApiError("Validation failed", { status: 422, code: "VALIDATION_ERROR" });
  assert.equal(normalizeNetworkError(httpErr), httpErr);

  const origNavigator = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: false },
      configurable: true,
    });
    const offlineErr = normalizeNetworkError(new TypeError("Failed to fetch"));
    assert.equal(offlineErr instanceof ApiError, true);
    assert.equal(offlineErr.code, "OFFLINE_ERROR");
    assert.equal(offlineErr.status, 0);

    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: true },
      configurable: true,
    });
    const netErr = normalizeNetworkError(new TypeError("Failed to fetch"));
    assert.equal(netErr instanceof ApiError, true);
    assert.equal(netErr.code, "NETWORK_ERROR");
    assert.equal(netErr.status, 0);
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      value: origNavigator,
      configurable: true,
    });
  }
});

test("apiRequest preserves HTTP 401/403/404/422/500 and never retries network errors", async () => {
  const origFetch = globalThis.fetch;
  let callCount = 0;

  try {
    globalThis.fetch = async () => {
      callCount += 1;
      throw new TypeError("Failed to fetch");
    };
    await assert.rejects(
      () => apiRequest("/tasks", { method: "POST", withAuth: false, body: "{}" }),
      (err) => err instanceof ApiError && err.status === 0
    );
    assert.equal(callCount, 1);

    for (const status of [403, 404, 422, 500]) {
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ error: { message: `Err ${status}`, code: `E_${status}` } }), {
          status,
          headers: { "content-type": "application/json" },
        });
      await assert.rejects(
        () => apiRequest("/tasks", { method: "GET", withAuth: false }),
        (err) => err instanceof ApiError && err.status === status && err.message === `Err ${status}`
      );
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("pwaUpdateStore handles waiting worker, Later dismissal, form deferral, and explicit activation", async () => {
  const store = createPwaUpdateStore();
  let activatedCount = 0;
  let notifications = 0;
  const unsub = store.subscribe(() => {
    notifications += 1;
  });

  store.markNeedRefresh(async () => {
    activatedCount += 1;
  });
  assert.equal(store.getState().needRefresh, true);
  assert.equal(store.getState().dismissed, false);

  // Repeated markNeedRefresh while visible does not duplicate notifications
  store.markNeedRefresh();
  assert.equal(notifications, 1);

  // Later dismisses without activating waiting worker
  store.dismiss();
  assert.equal(store.getState().dismissed, true);
  assert.equal(activatedCount, 0);

  // Re-marking after dismissal surfaces update again
  store.markNeedRefresh();
  assert.equal(store.getState().dismissed, false);

  // Active form editing defers reload safely
  const deferred = await store.applyUpdate({ isEditingForm: true });
  assert.equal(deferred, false);
  assert.equal(activatedCount, 0);
  assert.ok(store.getState().deferredMessage.length > 0);

  // Explicit update when not editing triggers activation once
  const applied = await store.applyUpdate({ isEditingForm: false });
  assert.equal(applied, true);
  assert.equal(activatedCount, 1);

  // Double-click prevented while updating
  const second = await store.applyUpdate({ isEditingForm: false });
  assert.equal(second, false);
  assert.equal(activatedCount, 1);

  unsub();
});

test("getInitialOnlineStatus and detectInstallEnvironment handle browser capabilities", () => {
  const origNavigator = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: false },
      configurable: true,
    });
    assert.equal(getInitialOnlineStatus(), false);
  } finally {
    Object.defineProperty(globalThis, "navigator", {
      value: origNavigator,
      configurable: true,
    });
  }

  assert.deepEqual(
    detectInstallEnvironment({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
      displayModeStandalone: false,
      navigatorStandalone: false,
    }),
    { isStandalone: false, isIos: true, isSafari: true }
  );

  assert.deepEqual(
    detectInstallEnvironment({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0.0.0",
      displayModeStandalone: true,
      navigatorStandalone: false,
    }),
    { isStandalone: true, isIos: false, isSafari: false }
  );
});
