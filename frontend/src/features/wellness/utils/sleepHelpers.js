import { addCalendarDays, getDateKeyInZone } from "../../../lib/dateUtils.js";

export function formatSleepDuration(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) {
    return "—";
  }
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} hr`;
  return `${hours} hr ${mins} min`;
}

function getTimeHHMMInZone(isoString, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(isoString));
    const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
    const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
    return `${hour === "24" ? "00" : hour}:${minute}`;
  } catch {
    return "00:00";
  }
}

export function buildDefaultSleepFormState({
  todayKey,
  editingLog = null,
  userTimezone = "UTC",
}) {
  if (editingLog) {
    return {
      sleepDate: editingLog.sleep_date,
      bedtimeDate: getDateKeyInZone(editingLog.bedtime_at, userTimezone),
      bedtimeTime: getTimeHHMMInZone(editingLog.bedtime_at, userTimezone),
      wakeDate: getDateKeyInZone(editingLog.wake_at, userTimezone),
      wakeTime: getTimeHHMMInZone(editingLog.wake_at, userTimezone),
      qualityRating:
        editingLog.quality_rating != null ? String(editingLog.quality_rating) : "",
    };
  }

  return {
    sleepDate: todayKey,
    bedtimeDate: addCalendarDays(todayKey, -1),
    bedtimeTime: "23:00",
    wakeDate: todayKey,
    wakeTime: "07:00",
    qualityRating: "",
  };
}

export function validateAndBuildSleepPayload({
  sleepDate,
  bedtimeDate,
  bedtimeTime,
  wakeDate,
  wakeTime,
  qualityRating,
}) {
  if (!sleepDate) {
    return { error: "Sleep date is required.", payload: null };
  }
  if (!bedtimeDate || !bedtimeTime) {
    return { error: "Bedtime date and time are required.", payload: null };
  }
  if (!wakeDate || !wakeTime) {
    return { error: "Wake-up date and time are required.", payload: null };
  }

  const bedtimeStr = `${bedtimeDate}T${bedtimeTime.length === 5 ? `${bedtimeTime}:00` : bedtimeTime}`;
  const wakeStr = `${wakeDate}T${wakeTime.length === 5 ? `${wakeTime}:00` : wakeTime}`;
  if (wakeStr <= bedtimeStr) {
    return { error: "Wake-up time must be after bedtime.", payload: null };
  }

  let parsedQuality = null;
  if (qualityRating !== "" && qualityRating !== null && qualityRating !== undefined) {
    const num = Number(qualityRating);
    if (!Number.isInteger(num) || num < 1 || num > 5) {
      return { error: "Quality rating must be between 1 and 5.", payload: null };
    }
    parsedQuality = num;
  }

  return {
    error: "",
    payload: {
      sleep_date: sleepDate,
      bedtime_at: bedtimeStr,
      wake_at: wakeStr,
      quality_rating: parsedQuality,
    },
  };
}

export function hasSleepTrendData(trend) {
  return Array.isArray(trend) && trend.some((p) => p.duration_minutes != null);
}
