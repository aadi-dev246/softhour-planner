import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSchedulingSuggestions,
  isHabitScheduledForDate,
} from "./calendarSuggestions.js";

test("isHabitScheduledForDate respects daily and custom_days schedules", () => {
  // 2026-12-25 is Friday (Python weekday 4)
  assert.equal(
    isHabitScheduledForDate({ frequency_type: "daily", is_archived: false }, "2026-12-25"),
    true
  );
  assert.equal(
    isHabitScheduledForDate(
      { frequency_type: "custom_days", custom_days: [4], is_archived: false },
      "2026-12-25"
    ),
    true
  );
  assert.equal(
    isHabitScheduledForDate(
      { frequency_type: "custom_days", custom_days: [0, 2], is_archived: false },
      "2026-12-25"
    ),
    false
  );
  assert.equal(
    isHabitScheduledForDate({ frequency_type: "daily", is_archived: true }, "2026-12-25"),
    false
  );
});

test("buildSchedulingSuggestions avoids conflicts and supports dismissal", () => {
  const events = [
    {
      id: 1,
      title: "Morning Standup",
      all_day: false,
      start_at: "2026-12-25T08:00:00Z",
      end_at: "2026-12-25T09:00:00Z",
    },
  ];
  const habits = [
    {
      id: 10,
      title: "Morning Reading",
      frequency_type: "daily",
      completed_on_date: false,
      is_archived: false,
    },
  ];

  const suggestions = buildSchedulingSuggestions({
    dateKey: "2026-12-25",
    events,
    habits,
    userPreferences: { daily_water_goal_ml: 2500 },
    dismissedIds: [],
    userTimezone: "UTC",
  });

  const habitSug = suggestions.find((s) => s.kind === "habit");
  assert.ok(habitSug);
  // 08:00 conflicts with Morning Standup (08:00-09:00), so it picks 12:30
  assert.equal(habitSug.startTime, "12:30");

  const afterDismiss = buildSchedulingSuggestions({
    dateKey: "2026-12-25",
    events,
    habits,
    userPreferences: { daily_water_goal_ml: 2500 },
    dismissedIds: [habitSug.id],
    userTimezone: "UTC",
  });
  assert.equal(afterDismiss.some((s) => s.id === habitSug.id), false);
});
