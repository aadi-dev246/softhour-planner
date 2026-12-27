export const BREATHING_PATTERNS = {
  box_breathing: {
    key: "box_breathing",
    label: "Box Breathing",
    description: "Balanced 4-4-4-4 rhythm to steady focus and calm.",
    steps: [
      { label: "Inhale", seconds: 4, scale: 1.28 },
      { label: "Hold", seconds: 4, scale: 1.28 },
      { label: "Exhale", seconds: 4, scale: 0.85 },
      { label: "Hold", seconds: 4, scale: 0.85 },
    ],
  },
  "4_7_8": {
    key: "4_7_8",
    label: "4-7-8 Relaxing",
    description: "Deep parasympathetic exhale for evening wind-down.",
    steps: [
      { label: "Inhale", seconds: 4, scale: 1.28 },
      { label: "Hold", seconds: 7, scale: 1.28 },
      { label: "Exhale", seconds: 8, scale: 0.82 },
    ],
  },
  calm_breath: {
    key: "calm_breath",
    label: "Calm Breath",
    description: "Gentle 4-second inhale and 6-second exhale.",
    steps: [
      { label: "Inhale", seconds: 4, scale: 1.25 },
      { label: "Exhale", seconds: 6, scale: 0.85 },
    ],
  },
  energizing_breath: {
    key: "energizing_breath",
    label: "Energizing Breath",
    description: "Crisp 4-2-4 cadence for gentle daytime clarity.",
    steps: [
      { label: "Inhale", seconds: 4, scale: 1.28 },
      { label: "Hold", seconds: 2, scale: 1.28 },
      { label: "Exhale", seconds: 4, scale: 0.85 },
    ],
  },
};

export function getBreathingPhase(patternKey, elapsedSeconds) {
  const pattern = BREATHING_PATTERNS[patternKey] || BREATHING_PATTERNS.box_breathing;
  const cycleLength = pattern.steps.reduce((sum, s) => sum + s.seconds, 0);
  const safeElapsed = Math.max(0, Math.floor(elapsedSeconds));
  let pos = safeElapsed % cycleLength;

  for (const step of pattern.steps) {
    if (pos < step.seconds) {
      return {
        label: step.label,
        secondsRemainingInPhase: step.seconds - pos,
        scale: step.scale,
      };
    }
    pos -= step.seconds;
  }

  const first = pattern.steps[0];
  return {
    label: first.label,
    secondsRemainingInPhase: first.seconds,
    scale: first.scale,
  };
}

export function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function shouldRecordCompletedSession(isCompleted, durationSeconds) {
  return Boolean(isCompleted && Number(durationSeconds) >= 30);
}
