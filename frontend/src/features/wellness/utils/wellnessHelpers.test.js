import assert from "node:assert/strict";
import test from "node:test";
import {
  computeWaterGoalProgress,
  hasAnyWellnessData,
  validateJournalNote,
  validateWaterAmount,
} from "./wellnessHelpers.js";

test("water validation and goal progress calculation", () => {
  assert.equal(computeWaterGoalProgress(1000, 2000), 50);
  assert.equal(computeWaterGoalProgress(2500, 2000), 100);
  assert.equal(validateWaterAmount(250), "");
  assert.notEqual(validateWaterAmount(10), "");
  assert.notEqual(validateWaterAmount(6000), "");
});

test("journal validation and empty wellness summary detection", () => {
  assert.equal(validateJournalNote("Peaceful day"), "");
  assert.notEqual(validateJournalNote("a".repeat(2001)), "");

  assert.equal(
    hasAnyWellnessData({
      water_history: [{ total_ml: 0 }],
      mood_trend: [{ mood_score: null }],
      mindfulness_history: [{ minutes: 0 }],
    }),
    false
  );
  assert.equal(
    hasAnyWellnessData({
      water_history: [{ total_ml: 250 }],
      mood_trend: [],
      mindfulness_history: [],
    }),
    true
  );
});
