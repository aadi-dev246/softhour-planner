import assert from "node:assert/strict";
import test from "node:test";
import { formatEstimatedDuration, parseEstimatedDurationInput } from "./taskHelpers.js";

test("formatEstimatedDuration formats minutes cleanly", () => {
  assert.equal(formatEstimatedDuration(null), "");
  assert.equal(formatEstimatedDuration(undefined), "");
  assert.equal(formatEstimatedDuration(0), "");
  assert.equal(formatEstimatedDuration(30), "30 min");
  assert.equal(formatEstimatedDuration(60), "1 hr");
  assert.equal(formatEstimatedDuration(90), "1 hr 30 min");
  assert.equal(formatEstimatedDuration(120), "2 hr");
});

test("parseEstimatedDurationInput validates bounds and null handling", () => {
  assert.deepEqual(parseEstimatedDurationInput(""), { value: null, error: "" });
  assert.deepEqual(parseEstimatedDurationInput("   "), { value: null, error: "" });
  assert.deepEqual(parseEstimatedDurationInput("45"), { value: 45, error: "" });
  assert.deepEqual(parseEstimatedDurationInput("10080"), { value: 10080, error: "" });

  assert.ok(parseEstimatedDurationInput("0").error);
  assert.ok(parseEstimatedDurationInput("-5").error);
  assert.ok(parseEstimatedDurationInput("10081").error);
  assert.ok(parseEstimatedDurationInput("12.5").error);
});
