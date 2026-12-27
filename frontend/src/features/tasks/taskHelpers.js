export function formatEstimatedDuration(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) {
    return "";
  }
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) {
    return `${mins} min`;
  }
  if (mins === 0) {
    return `${hours} hr`;
  }
  return `${hours} hr ${mins} min`;
}

export function parseEstimatedDurationInput(rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    return { value: null, error: "" };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      value: null,
      error: "Estimated duration must be a positive whole number of minutes (1–10080).",
    };
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10080) {
    return {
      value: null,
      error: "Estimated duration must be between 1 and 10080 minutes.",
    };
  }
  return { value: parsed, error: "" };
}
