import assert from "node:assert/strict";
import test from "node:test";
import {
  addCalendarDays,
  diffCalendarDays,
  formatTimeInZone,
  getDateKeyInZone,
  getMonthGridDays,
  getMonthQueryBounds,
  getWeekDays,
  getWeekQueryBounds,
  toLocalDateTimeInput,
} from "./dateUtils.js";

test("getDateKeyInZone prevents off-by-one-day shift across UTC and IANA timezones", () => {
  // 2026-12-24T02:30:00Z is still Dec 23 at 9:30 PM in America/New_York (EST = UTC-5)
  const utcIso = "2026-12-24T02:30:00Z";
  assert.equal(getDateKeyInZone(utcIso, "UTC"), "2026-12-24");
  assert.equal(getDateKeyInZone(utcIso, "America/New_York"), "2026-12-23");
  assert.equal(getDateKeyInZone(utcIso, "Asia/Kolkata"), "2026-12-24");
});

test("toLocalDateTimeInput and formatTimeInZone format UTC timestamps in user timezone", () => {
  const utcIso = "2026-01-15T14:30:00Z";
  assert.equal(toLocalDateTimeInput(utcIso, "America/New_York"), "2026-01-15T09:30");
  assert.equal(formatTimeInZone(utcIso, "America/New_York", "24h"), "09:30");
});

test("getMonthGridDays respects week_start_day and pads to full weeks", () => {
  // Dec 2026 starts on Tuesday (Dec 1 = Tue)
  const monGrid = getMonthGridDays(2026, 11, "monday");
  assert.equal(monGrid[0], null);
  assert.equal(monGrid[1].dateKey, "2026-12-01");
  assert.equal(monGrid.length % 7, 0);

  const sunGrid = getMonthGridDays(2026, 11, "sunday");
  assert.equal(sunGrid[0], null);
  assert.equal(sunGrid[1], null);
  assert.equal(sunGrid[2].dateKey, "2026-12-01");
});

test("getMonthQueryBounds returns full first-to-last day bounds", () => {
  const bounds = getMonthQueryBounds(2026, 1); // February 2026 (28 days)
  assert.deepEqual(bounds, {
    start: "2026-02-01T00:00:00",
    end: "2026-02-28T23:59:59",
  });
});

test("addCalendarDays handles zero, month/year boundaries, leap years, and invalid inputs", () => {
  assert.equal(addCalendarDays("2026-05-10", 0), "2026-05-10");
  assert.equal(addCalendarDays("2026-01-31", 1), "2026-02-01");
  assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addCalendarDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addCalendarDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addCalendarDays("2025-02-28", 1), "2025-03-01");
  assert.equal(addCalendarDays("2026-02-29", 1), "");
  assert.equal(addCalendarDays("invalid-date", 3), "");
  assert.equal(addCalendarDays("2026-05-10", 1.5), "");
});

test("diffCalendarDays computes signed calendar differences and rejects invalid dates", () => {
  assert.equal(diffCalendarDays("2026-05-10", "2026-05-10"), 0);
  assert.equal(diffCalendarDays("2026-05-10", "2026-05-15"), 5);
  assert.equal(diffCalendarDays("2026-05-15", "2026-05-10"), -5);
  assert.equal(diffCalendarDays("2026-12-30", "2027-01-02"), 3);
  assert.equal(diffCalendarDays("2024-02-28", "2024-03-01"), 2);
  assert.equal(diffCalendarDays("2025-02-28", "2025-03-01"), 1);
  assert.equal(diffCalendarDays("2026-02-29", "2026-03-01"), null);
  assert.equal(diffCalendarDays("bad", "2026-03-01"), null);
});

test("getWeekDays and getWeekQueryBounds respect weekStartDay across month boundaries", () => {
  // 2026-12-30 is Wednesday
  const monWeek = getWeekDays("2026-12-30", "monday");
  assert.equal(monWeek.length, 7);
  assert.equal(monWeek[0].dateKey, "2026-12-28");
  assert.equal(monWeek[6].dateKey, "2027-01-03");

  const sunWeek = getWeekDays("2026-12-30", "sunday");
  assert.equal(sunWeek[0].dateKey, "2026-12-27");
  assert.equal(sunWeek[6].dateKey, "2027-01-02");

  const bounds = getWeekQueryBounds("2026-12-30", "monday");
  assert.deepEqual(bounds, {
    start: "2026-12-28T00:00:00",
    end: "2027-01-03T23:59:59",
  });
});
