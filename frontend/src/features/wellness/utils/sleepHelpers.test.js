import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDefaultSleepFormState,
  formatSleepDuration,
  hasSleepTrendData,
  validateAndBuildSleepPayload,
} from "./sleepHelpers.js";

test("formatSleepDuration formats server-computed minutes cleanly", () => {
  assert.equal(formatSleepDuration(null), "—");
  assert.equal(formatSleepDuration(45), "45 min");
  assert.equal(formatSleepDuration(480), "8 hr");
  assert.equal(formatSleepDuration(465), "7 hr 45 min");
});

test("buildDefaultSleepFormState handles overnight default and timezone editing", () => {
  const def = buildDefaultSleepFormState({ todayKey: "2026-12-25", userTimezone: "Asia/Kolkata" });
  assert.equal(def.sleepDate, "2026-12-25");
  assert.equal(def.bedtimeDate, "2026-12-24");
  assert.equal(def.wakeDate, "2026-12-25");

  const editing = buildDefaultSleepFormState({
    todayKey: "2026-12-25",
    userTimezone: "Asia/Kolkata",
    editingLog: {
      sleep_date: "2026-12-25",
      bedtime_at: "2026-12-24T18:00:00Z", // 23:30 IST
      wake_at: "2026-12-25T01:45:00Z",    // 07:15 IST
      quality_rating: 4,
    },
  });
  assert.equal(editing.bedtimeDate, "2026-12-24");
  assert.equal(editing.bedtimeTime, "23:30");
  assert.equal(editing.wakeDate, "2026-12-25");
  assert.equal(editing.wakeTime, "07:15");
  assert.equal(editing.qualityRating, "4");
});

test("validateAndBuildSleepPayload validates overnight window and quality", () => {
  const badWindow = validateAndBuildSleepPayload({
    sleepDate: "2026-12-25",
    bedtimeDate: "2026-12-25",
    bedtimeTime: "08:00",
    wakeDate: "2026-12-25",
    wakeTime: "07:00",
    qualityRating: "4",
  });
  assert.ok(badWindow.error);

  const valid = validateAndBuildSleepPayload({
    sleepDate: "2026-12-25",
    bedtimeDate: "2026-12-24",
    bedtimeTime: "23:30",
    wakeDate: "2026-12-25",
    wakeTime: "07:15",
    qualityRating: "",
  });
  assert.equal(valid.error, "");
  assert.deepEqual(valid.payload, {
    sleep_date: "2026-12-25",
    bedtime_at: "2026-12-24T23:30:00",
    wake_at: "2026-12-25T07:15:00",
    quality_rating: null,
  });
});

test("hasSleepTrendData returns false when all days are null", () => {
  assert.equal(hasSleepTrendData([{ date: "2026-12-25", duration_minutes: null }]), false);
  assert.equal(hasSleepTrendData([{ date: "2026-12-25", duration_minutes: 450 }]), true);
});
