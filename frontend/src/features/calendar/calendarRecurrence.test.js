import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import {
  applyOptimisticEventMove,
  buildEventFormInitialState,
  buildMoveEventPayload,
  getEventInstanceKey,
  normalizeWeekdays,
  resolveRecurringEditTarget,
  validateAndBuildEventPayload,
} from "./calendarHelpers.js";

const require = createRequire(import.meta.url);
const esbuild = require(path.resolve("node_modules/esbuild"));
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

let cachedBundle = null;

async function getBundle() {
  if (cachedBundle) return cachedBundle;
  const result = await esbuild.build({
    stdin: {
      contents: `
        export { calendarApi } from "./src/features/calendar/calendarApi.js";
        export { EventModal } from "./src/features/calendar/EventModal.jsx";
        export { MoveEventModal } from "./src/features/calendar/MoveEventModal.jsx";
        export { RecurrenceScopeModal } from "./src/features/calendar/RecurrenceScopeModal.jsx";
        export { ThemeProvider } from "./src/context/ThemeContext.jsx";
      `,
      resolveDir: path.resolve("."),
      loader: "js",
    },
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
    jsx: "automatic",
    define: { "import.meta.env": "{}" },
    external: ["react", "react-dom", "lucide-react", "framer-motion"],
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function("exports", "require", "module", code);
  fn(mod.exports, require, mod);
  cachedBundle = mod.exports;
  return cachedBundle;
}

test("calendarApi getMasterEvent and deleteEvent construct exact URLs and options", async () => {
  const { calendarApi } = await getBundle();
  const calls = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init?.method });
    if (init?.method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify({ id: 42, is_recurring: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const master = await calendarApi.getMasterEvent(42);
    assert.equal(master.id, 42);
    await calendarApi.deleteEvent(42);
    await calendarApi.deleteEvent(42, {
      scope: "this_occurrence",
      occurrenceDate: "2026-05-10",
    });
    await calendarApi.deleteEvent(42, { scope: "all_events" });

    assert.deepEqual(calls, [
      { url: "/api/v1/calendar/events/42", method: "GET" },
      { url: "/api/v1/calendar/events/42", method: "DELETE" },
      {
        url: "/api/v1/calendar/events/42?scope=this_occurrence&occurrence_date=2026-05-10",
        method: "DELETE",
      },
      { url: "/api/v1/calendar/events/42?scope=all_events", method: "DELETE" },
    ]);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("recurrence validation handles interval, weekdays, end date, count, and none reset", () => {
  const base = buildEventFormInitialState({ defaultDateKey: "2026-06-01" });

  // Valid weekly with unsorted/duplicate weekdays
  assert.deepEqual(normalizeWeekdays([4, 0, 4, 2]), [0, 2, 4]);
  const weeklyOk = validateAndBuildEventPayload({
    ...base,
    title: "Team Sync",
    recurrenceFrequency: "weekly",
    recurrenceInterval: "2",
    recurrenceDaysOfWeek: [4, 0, 4],
    recurrenceEndDate: "2026-07-01",
    recurrenceCount: "10",
  });
  assert.equal(weeklyOk.error, "");
  assert.deepEqual(weeklyOk.payload.recurrence_days_of_week, [0, 4]);
  assert.equal(weeklyOk.payload.recurrence_interval, 2);
  assert.equal(weeklyOk.payload.recurrence_count, 10);

  // Invalid interval (0, 366, decimal)
  assert.match(
    validateAndBuildEventPayload({
      ...base,
      title: "Bad",
      recurrenceFrequency: "daily",
      recurrenceInterval: "0",
    }).error,
    /1 and 365/
  );
  assert.match(
    validateAndBuildEventPayload({
      ...base,
      title: "Bad",
      recurrenceFrequency: "daily",
      recurrenceInterval: "366",
    }).error,
    /1 and 365/
  );

  // End date before start date
  assert.match(
    validateAndBuildEventPayload({
      ...base,
      title: "Bad End",
      recurrenceFrequency: "daily",
      recurrenceEndDate: "2026-05-31",
    }).error,
    /on or after the event start date/
  );

  // Occurrence count out of bounds
  assert.match(
    validateAndBuildEventPayload({
      ...base,
      title: "Bad Count",
      recurrenceFrequency: "monthly",
      recurrenceCount: "1001",
    }).error,
    /1 and 1000/
  );

  // Frequency changed back to none resets recurrence metadata
  const resetNone = validateAndBuildEventPayload({
    ...base,
    title: "One-off",
    recurrenceFrequency: "none",
    recurrenceInterval: "3",
    recurrenceDaysOfWeek: [1, 3],
    recurrenceEndDate: "2026-08-01",
    recurrenceCount: "5",
  });
  assert.equal(resetNone.error, "");
  assert.equal(resetNone.payload.recurrence_frequency, "none");
  assert.equal(resetNone.payload.recurrence_interval, 1);
  assert.equal(resetNone.payload.recurrence_days_of_week, null);
  assert.equal(resetNone.payload.recurrence_end_date, null);
  assert.equal(resetNone.payload.recurrence_count, null);
});

test("scope-aware editing separates expanded occurrence from master anchor", () => {
  const expandedOccurrence = {
    id: 12,
    title: "Moved May 10 Sync",
    description: "Occurrence override",
    start_at: "2026-05-12T14:00:00Z", // moved 2 days later than occurrence_date!
    end_at: "2026-05-12T15:00:00Z",
    all_day: false,
    color_tag: "amber",
    category: "Focus",
    recurrence_frequency: "daily",
    recurrence_interval: 1,
    recurrence_days_of_week: null,
    recurrence_end_date: null,
    recurrence_count: 10,
    is_recurring: true,
    occurrence_date: "2026-05-10",
    is_exception: true,
  };

  const masterEvent = {
    ...expandedOccurrence,
    title: "Daily Sync",
    description: "Master series",
    start_at: "2026-05-01T09:00:00Z",
    end_at: "2026-05-01T10:00:00Z",
    color_tag: "sage",
    occurrence_date: null,
    is_exception: false,
  };

  // 1. This occurrence only: uses expanded occurrence values, keeps original occurrence_date, excludes recurrence_*
  const occTarget = resolveRecurringEditTarget({
    expandedOccurrence,
    masterEvent,
    scope: "this_occurrence",
  });
  const occState = buildEventFormInitialState({
    initialEvent: occTarget.initialEvent,
    userTimezone: "UTC",
  });
  assert.equal(occState.title, "Moved May 10 Sync");
  assert.equal(occState.startDateTime, "2026-05-12T14:00");
  const occPatch = validateAndBuildEventPayload(occState, {
    editScope: occTarget.editScope,
    occurrenceDate: occTarget.occurrenceDate,
  });
  assert.equal(occPatch.error, "");
  assert.equal(occPatch.payload.scope, "this_occurrence");
  assert.equal(occPatch.payload.occurrence_date, "2026-05-10");
  assert.equal("recurrence_frequency" in occPatch.payload, false);
  assert.equal("recurrence_interval" in occPatch.payload, false);

  // 2. Entire series: uses master anchor timestamps and recurrence rules
  const seriesTarget = resolveRecurringEditTarget({
    expandedOccurrence,
    masterEvent,
    scope: "all_events",
  });
  const seriesState = buildEventFormInitialState({
    initialEvent: seriesTarget.initialEvent,
    userTimezone: "UTC",
  });
  assert.equal(seriesState.title, "Daily Sync");
  assert.equal(seriesState.startDateTime, "2026-05-01T09:00");
  const seriesPatch = validateAndBuildEventPayload(seriesState, {
    editScope: seriesTarget.editScope,
    occurrenceDate: seriesTarget.occurrenceDate,
  });
  assert.equal(seriesPatch.error, "");
  assert.equal(seriesPatch.payload.scope, "all_events");
  assert.equal(seriesPatch.payload.start_at, "2026-05-01T09:00:00");
  assert.equal(seriesPatch.payload.recurrence_frequency, "daily");
});

test("EventModal and RecurrenceScopeModal render accessible recurrence and scope controls", async () => {
  const { EventModal, RecurrenceScopeModal, ThemeProvider } = await getBundle();

  const createHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(EventModal, {
        isOpen: true,
        onClose: () => {},
        onSubmit: () => {},
        defaultDateKey: "2026-12-24",
        userTimezone: "UTC",
      })
    )
  );
  assert.match(createHtml, /Does not repeat/);
  assert.match(createHtml, /Daily/);
  assert.match(createHtml, /Weekly/);

  const occEditHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(EventModal, {
        isOpen: true,
        onClose: () => {},
        onSubmit: () => {},
        editScope: "this_occurrence",
        occurrenceDate: "2026-12-24",
        initialEvent: {
          id: 1,
          title: "Standup",
          start_at: "2026-12-24T09:00:00Z",
          end_at: "2026-12-24T09:30:00Z",
          all_day: false,
          recurrence_frequency: "daily",
        },
        userTimezone: "UTC",
      })
    )
  );
  assert.match(occEditHtml, /Edit Occurrence/);
  assert.doesNotMatch(occEditHtml, /Does not repeat/);

  const scopeHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(RecurrenceScopeModal, {
        isOpen: true,
        mode: "edit",
        eventTitle: "Standup",
        occurrenceDate: "2026-12-24",
        onSelectScope: () => {},
        onClose: () => {},
      })
    )
  );
  assert.match(scopeHtml, /This occurrence only/);
  assert.match(scopeHtml, /Entire series/);
});

test("buildMoveEventPayload handles non-recurring, all-day, multi-day, year-boundary, and invalid moves", () => {
  // Timed event across year boundary in America/New_York (EST = UTC-5)
  const timedEvent = {
    id: 7,
    title: "Evening Focus",
    start_at: "2026-12-31T23:00:00Z", // 18:00 EST on Dec 31
    end_at: "2027-01-01T00:30:00Z",   // 19:30 EST on Dec 31
    all_day: false,
    is_recurring: false,
  };
  const movedYear = buildMoveEventPayload({
    event: timedEvent,
    targetDateKey: "2027-01-02",
    userTimezone: "America/New_York",
  });
  assert.equal(movedYear.error, "");
  assert.equal(movedYear.isNoop, false);
  assert.deepEqual(movedYear.payload, {
    start_at: "2027-01-02T18:00:00",
    end_at: "2027-01-02T19:30:00",
    all_day: false,
  });

  // Multi-day all-day event (3 days: Jun 10..12 -> Jun 29..Jul 1)
  const multiAllDay = {
    id: 8,
    title: "Retreat",
    start_at: "2026-06-10T00:00:00Z",
    end_at: "2026-06-12T23:59:59Z",
    all_day: true,
    is_recurring: false,
  };
  const movedMulti = buildMoveEventPayload({
    event: multiAllDay,
    targetDateKey: "2026-06-29",
    userTimezone: "UTC",
  });
  assert.equal(movedMulti.error, "");
  assert.deepEqual(movedMulti.payload, {
    start_at: "2026-06-29T00:00:00",
    end_at: "2026-07-01T23:59:59",
    all_day: true,
  });

  // Same-day no-op and invalid destination
  assert.equal(
    buildMoveEventPayload({
      event: multiAllDay,
      targetDateKey: "2026-06-10",
      userTimezone: "UTC",
    }).isNoop,
    true
  );
  assert.match(
    buildMoveEventPayload({
      event: multiAllDay,
      targetDateKey: "2026-02-29",
      userTimezone: "UTC",
    }).error,
    /valid destination date/
  );
});

test("buildMoveEventPayload handles recurring this_occurrence and all_events series shift", () => {
  // Occurrence originally on May 10, already moved earlier than anchor (May 5) to May 3
  const occurrence = {
    id: 21,
    title: "Weekly Review",
    start_at: "2026-05-03T14:00:00Z",
    end_at: "2026-05-03T15:30:00Z",
    all_day: false,
    is_recurring: true,
    occurrence_date: "2026-05-10",
    is_exception: true,
  };
  const master = {
    id: 21,
    title: "Weekly Review",
    start_at: "2026-05-05T09:00:00Z",
    end_at: "2026-05-05T10:00:00Z",
    all_day: false,
    is_recurring: true,
    recurrence_frequency: "weekly",
    recurrence_interval: 2,
    recurrence_days_of_week: [1, 3],
    recurrence_end_date: "2026-07-31",
    recurrence_count: 12,
  };

  // 1. This occurrence only: moves May 3 -> May 4, preserves original occurrence_date May 10, excludes recurrence_*
  const occMove = buildMoveEventPayload({
    event: occurrence,
    targetDateKey: "2026-05-04",
    scope: "this_occurrence",
    userTimezone: "UTC",
  });
  assert.equal(occMove.error, "");
  assert.deepEqual(occMove.payload, {
    start_at: "2026-05-04T14:00:00",
    end_at: "2026-05-04T15:30:00",
    all_day: false,
    scope: "this_occurrence",
    occurrence_date: "2026-05-10",
  });
  assert.equal("recurrence_frequency" in occMove.payload, false);

  // 2. Entire series: moving occurrence May 3 -> May 6 (+3 days) shifts master May 5 -> May 8, keeping 09:00-10:00 & rules
  const seriesMove = buildMoveEventPayload({
    event: occurrence,
    masterEvent: master,
    targetDateKey: "2026-05-06",
    scope: "all_events",
    userTimezone: "UTC",
  });
  assert.equal(seriesMove.error, "");
  assert.deepEqual(seriesMove.payload, {
    start_at: "2026-05-08T09:00:00",
    end_at: "2026-05-08T10:00:00",
    all_day: false,
    scope: "all_events",
    recurrence_frequency: "weekly",
    recurrence_interval: 2,
    recurrence_days_of_week: [1, 3],
    recurrence_end_date: "2026-07-31",
    recurrence_count: 12,
  });
});

test("applyOptimisticEventMove updates only target instance and preserves original array for rollback", () => {
  const ev1 = {
    id: 5,
    title: "Standup",
    start_at: "2026-06-01T09:00:00Z",
    end_at: "2026-06-01T09:30:00Z",
    is_recurring: true,
    occurrence_date: "2026-06-01",
    is_exception: false,
  };
  const ev2 = {
    id: 5,
    title: "Standup",
    start_at: "2026-06-02T09:00:00Z",
    end_at: "2026-06-02T09:30:00Z",
    is_recurring: true,
    occurrence_date: "2026-06-02",
    is_exception: false,
  };
  const original = [ev1, ev2];
  assert.notEqual(getEventInstanceKey(ev1), getEventInstanceKey(ev2));

  const optimistic = applyOptimisticEventMove(original, {
    event: ev1,
    targetDateKey: "2026-06-04",
    userTimezone: "UTC",
  });
  assert.equal(optimistic[0].start_at, "2026-06-04T09:00:00.000Z");
  assert.equal(optimistic[0].is_exception, true);
  assert.equal(optimistic[1].start_at, "2026-06-02T09:00:00Z");
  // Original snapshot unchanged for rollback
  assert.equal(original[0].start_at, "2026-06-01T09:00:00Z");
});

test("MoveEventModal and Move mode RecurrenceScopeModal render accessible controls", async () => {
  const { MoveEventModal, RecurrenceScopeModal, ThemeProvider } = await getBundle();

  const moveHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(MoveEventModal, {
        isOpen: true,
        event: {
          id: 1,
          title: "Morning Walk",
          start_at: "2026-12-24T09:00:00Z",
          end_at: "2026-12-24T10:00:00Z",
          all_day: false,
        },
        userTimezone: "UTC",
        onConfirm: () => {},
        onClose: () => {},
      })
    )
  );
  assert.match(moveHtml, /Move Event to Date/);
  assert.match(moveHtml, /Destination Date/);
  assert.match(moveHtml, /Move Event/);

  const scopeMoveHtml = renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(RecurrenceScopeModal, {
        isOpen: true,
        mode: "move",
        eventTitle: "Standup",
        occurrenceDate: "2026-12-24",
        targetDate: "2026-12-26",
        onSelectScope: () => {},
        onClose: () => {},
      })
    )
  );
  assert.match(scopeMoveHtml, /Move Recurring Event/);
  assert.match(scopeMoveHtml, /This occurrence only/);
  assert.match(scopeMoveHtml, /Entire series/);
});
