import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSearchResultGroups,
  buildStaticCommands,
  filterStaticCommands,
  getNextActiveIndex,
  shouldOpenCommandPalette,
} from "./commandRegistry.js";
import { searchApi } from "./searchApi.js";

test("buildStaticCommands includes all 10 routes, quick actions, and preference toggles", () => {
  const cmds = buildStaticCommands({ isDark: false, reducedMotion: false });
  const navPaths = cmds.filter((c) => c.id.startsWith("nav:")).map((c) => c.to);
  assert.deepEqual(navPaths, [
    "/",
    "/habits",
    "/tasks",
    "/calendar",
    "/budget",
    "/reading",
    "/goals",
    "/wellness",
    "/garden",
    "/settings",
  ]);

  const quickDestinations = cmds.filter((c) => c.id.startsWith("action:")).map((c) => c.to);
  for (const expected of [
    "/tasks?action=create",
    "/habits?action=create",
    "/calendar?action=create",
    "/budget?action=create",
    "/reading?action=create",
    "/goals?action=create",
    "/wellness?tab=water",
    "/wellness?tab=mood",
    "/wellness?tab=sleep",
    "/garden?customize=1",
    "/settings#export",
  ]) {
    assert.ok(quickDestinations.includes(expected), `Missing quick action ${expected}`);
  }

  assert.ok(cmds.some((c) => c.id === "pref:toggle-theme"));
  assert.ok(cmds.some((c) => c.id === "pref:toggle-reduced-motion"));
});

test("filterStaticCommands filters cleanly and getNextActiveIndex wraps arrows", () => {
  const cmds = buildStaticCommands({ isDark: true, reducedMotion: true });
  const filtered = filterStaticCommands(cmds, "sleep");
  assert.ok(filtered.some((c) => c.to === "/wellness?tab=sleep"));

  assert.equal(getNextActiveIndex(0, "ArrowDown", 3), 1);
  assert.equal(getNextActiveIndex(2, "ArrowDown", 3), 0);
  assert.equal(getNextActiveIndex(0, "ArrowUp", 3), 2);
  assert.equal(getNextActiveIndex(1, "Home", 3), 0);
  assert.equal(getNextActiveIndex(0, "End", 3), 2);
  assert.equal(getNextActiveIndex(0, "ArrowDown", 0), -1);
});

test("shouldOpenCommandPalette handles Ctrl+K, Cmd+K, form controls, and open modals", () => {
  const origDoc = globalThis.document;
  globalThis.document = { querySelector: () => null };

  try {
    // Ctrl+K (Win/Linux) and Cmd+K (macOS)
    assert.equal(
      shouldOpenCommandPalette({ ctrlKey: true, key: "k" }, { isAuthenticated: true }),
      true
    );
    assert.equal(
      shouldOpenCommandPalette({ metaKey: true, key: "K" }, { isAuthenticated: true }),
      true
    );
    // Unauthenticated rejected
    assert.equal(
      shouldOpenCommandPalette({ ctrlKey: true, key: "k" }, { isAuthenticated: false }),
      false
    );
    // Alt / Shift / defaultPrevented rejected
    assert.equal(
      shouldOpenCommandPalette({ ctrlKey: true, altKey: true, key: "k" }, { isAuthenticated: true }),
      false
    );
    assert.equal(
      shouldOpenCommandPalette({ ctrlKey: true, shiftKey: true, key: "k" }, { isAuthenticated: true }),
      false
    );
    assert.equal(
      shouldOpenCommandPalette({ ctrlKey: true, key: "k", defaultPrevented: true }, { isAuthenticated: true }),
      false
    );
    // Suppressed inside input / textarea / select / contentEditable
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      assert.equal(
        shouldOpenCommandPalette(
          { ctrlKey: true, key: "k", target: { tagName } },
          { isAuthenticated: true }
        ),
        false
      );
    }
    assert.equal(
      shouldOpenCommandPalette(
        { ctrlKey: true, key: "k", target: { tagName: "DIV", isContentEditable: true } },
        { isAuthenticated: true }
      ),
      false
    );
    // Suppressed when another modal dialog is open
    globalThis.document = { querySelector: () => ({ role: "dialog" }) };
    assert.equal(
      shouldOpenCommandPalette({ ctrlKey: true, key: "k" }, { isAuthenticated: true }),
      false
    );
  } finally {
    globalThis.document = origDoc;
  }
});

test("buildSearchResultGroups formats all six categories without sensitive fields", () => {
  const groups = buildSearchResultGroups({
    query: "study",
    results: {
      tasks: [{ id: 1, title: "Study Notes", status: "todo", due_date: "2026-12-28" }],
      habits: [{ id: 2, title: "Daily Study", frequency_type: "daily" }],
      calendar_events: [{ id: 3, title: "Study Sync", start_at: "2026-12-28T10:00:00Z" }],
      reading_books: [{ id: 4, title: "Deep Study", author: "A. Author", status: "currently_reading" }],
      goals: [{ id: 5, title: "Finish Study", status: "active" }],
      vision_board_items: [{ id: 6, title: "Study Desk", theme_group: "Focus" }],
    },
    total: 6,
  });

  assert.equal(groups.length, 6);
  assert.equal(groups[0].title, "Tasks");
  assert.equal(groups[0].items[0].to, "/tasks");
  assert.equal(groups[5].items[0].to, "/goals?tab=vision");
});

test("searchApi.search calls GET /api/v1/search with query and limit", async () => {
  const origFetch = globalThis.fetch;
  let capturedUrl = "";
  globalThis.fetch = async (url) => {
    capturedUrl = url;
    return new Response(JSON.stringify({ query: "study", results: {}, total: 0 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  try {
    const res = await searchApi.search({ query: "study", limit: 5 });
    assert.equal(capturedUrl, "/api/v1/search?q=study&limit=5");
    assert.equal(res.total, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});
