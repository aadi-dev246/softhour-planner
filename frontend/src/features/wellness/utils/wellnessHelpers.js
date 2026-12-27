export const MOOD_LEVELS = [
  { key: "very_low", label: "Very Low", score: 1, tone: "danger" },
  { key: "low", label: "Low", score: 2, tone: "warning" },
  { key: "neutral", label: "Neutral", score: 3, tone: "neutral" },
  { key: "good", label: "Good", score: 4, tone: "sage" },
  { key: "excellent", label: "Excellent", score: 5, tone: "success" },
];

export const MOOD_MAP = Object.fromEntries(MOOD_LEVELS.map((m) => [m.key, m]));

export const EMOTION_TAG_SUGGESTIONS = [
  "calm",
  "grateful",
  "focused",
  "rested",
  "hopeful",
  "tired",
  "anxious",
  "overwhelmed",
];

export function computeWaterGoalProgress(totalMl, goalMl) {
  const safeGoal = Math.max(1, Number(goalMl) || 2000);
  const safeTotal = Math.max(0, Number(totalMl) || 0);
  return Math.min(100, Math.round((safeTotal / safeGoal) * 100));
}

export function validateWaterAmount(amount) {
  const num = Number(amount);
  if (!Number.isInteger(num) || num < 50 || num > 5000) {
    return "Water amount must be between 50 ml and 5,000 ml.";
  }
  return "";
}

export function validateJournalNote(note) {
  if (typeof note === "string" && note.length > 2000) {
    return "Journal entry must be 2,000 characters or fewer.";
  }
  return "";
}

export function hasAnyWellnessData(summary) {
  if (!summary) return false;
  const hasWater = (summary.water_history || []).some((d) => d.total_ml > 0);
  const hasMood = (summary.mood_trend || []).some((d) => d.mood_score !== null);
  const hasBreath = (summary.mindfulness_history || []).some((d) => d.minutes > 0);
  return hasWater || hasMood || hasBreath;
}
