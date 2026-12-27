import assert from "node:assert/strict";
import test from "node:test";
import {
  formatCountdown,
  getBreathingPhase,
  shouldRecordCompletedSession,
} from "./breathingHelpers.js";

test("getBreathingPhase transitions accurately across box_breathing and 4_7_8 cycles", () => {
  assert.equal(getBreathingPhase("box_breathing", 0).label, "Inhale");
  assert.equal(getBreathingPhase("box_breathing", 4).label, "Hold");
  assert.equal(getBreathingPhase("box_breathing", 8).label, "Exhale");
  assert.equal(getBreathingPhase("box_breathing", 12).label, "Hold");
  assert.equal(getBreathingPhase("box_breathing", 16).label, "Inhale");

  assert.equal(getBreathingPhase("4_7_8", 0).label, "Inhale");
  assert.equal(getBreathingPhase("4_7_8", 5).label, "Hold");
  assert.equal(getBreathingPhase("4_7_8", 12).label, "Exhale");
});

test("formatCountdown formats MM:SS cleanly and shouldRecordCompletedSession blocks stopped sessions", () => {
  assert.equal(formatCountdown(125), "02:05");
  assert.equal(formatCountdown(0), "00:00");
  assert.equal(shouldRecordCompletedSession(false, 120), false);
  assert.equal(shouldRecordCompletedSession(true, 15), false);
  assert.equal(shouldRecordCompletedSession(true, 120), true);
});
