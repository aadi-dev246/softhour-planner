import {
  addCalendarDays,
  diffCalendarDays,
  getDateKeyInZone,
  toLocalDateTimeInput,
} from "../../lib/dateUtils.js";

export const RECURRENCE_FREQUENCY_OPTIONS = [
  { value: "none", label: "Does not repeat" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

export const RECURRENCE_UNIT_LABELS = {
  daily: "day(s)",
  weekly: "week(s)",
  monthly: "month(s)",
  yearly: "year(s)",
};

export const WEEKDAY_OPTIONS = [
  { value: 0, label: "Mon", fullLabel: "Monday" },
  { value: 1, label: "Tue", fullLabel: "Tuesday" },
  { value: 2, label: "Wed", fullLabel: "Wednesday" },
  { value: 3, label: "Thu", fullLabel: "Thursday" },
  { value: 4, label: "Fri", fullLabel: "Friday" },
  { value: 5, label: "Sat", fullLabel: "Saturday" },
  { value: 6, label: "Sun", fullLabel: "Sunday" },
];

export function normalizeWeekdays(days) {
  if (!Array.isArray(days)) return [];
  const valid = days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return [...new Set(valid)].sort((a, b) => a - b);
}

export function buildEventFormInitialState({
  initialEvent = null,
  defaultDateKey = "2026-12-24",
  userTimezone = "UTC",
} = {}) {
  if (initialEvent) {
    return {
      title: initialEvent.title || "",
      description: initialEvent.description || "",
      allDay: Boolean(initialEvent.all_day),
      startDateTime: toLocalDateTimeInput(initialEvent.start_at, userTimezone),
      endDateTime: toLocalDateTimeInput(initialEvent.end_at, userTimezone),
      startDateOnly: getDateKeyInZone(initialEvent.start_at, userTimezone),
      endDateOnly: getDateKeyInZone(initialEvent.end_at, userTimezone),
      colorTag: initialEvent.color_tag || "sage",
      category: initialEvent.category || "",
      recurrenceFrequency: initialEvent.recurrence_frequency || "none",
      recurrenceInterval: String(initialEvent.recurrence_interval || 1),
      recurrenceDaysOfWeek: normalizeWeekdays(initialEvent.recurrence_days_of_week),
      recurrenceEndDate: initialEvent.recurrence_end_date || "",
      recurrenceCount:
        initialEvent.recurrence_count != null ? String(initialEvent.recurrence_count) : "",
    };
  }

  return {
    title: "",
    description: "",
    allDay: false,
    startDateTime: `${defaultDateKey}T09:00`,
    endDateTime: `${defaultDateKey}T10:00`,
    startDateOnly: defaultDateKey,
    endDateOnly: defaultDateKey,
    colorTag: "sage",
    category: "",
    recurrenceFrequency: "none",
    recurrenceInterval: "1",
    recurrenceDaysOfWeek: [],
    recurrenceEndDate: "",
    recurrenceCount: "",
  };
}

export function validateAndBuildEventPayload(
  formState,
  { editScope = null, occurrenceDate = null } = {}
) {
  const trimmedTitle = (formState.title || "").trim();
  if (!trimmedTitle) {
    return { error: "Event title is required.", payload: null };
  }

  const allDay = Boolean(formState.allDay);
  let startPayload;
  let endPayload;
  let startDateKey;

  if (allDay) {
    if (!formState.startDateOnly || !formState.endDateOnly) {
      return { error: "Start and end dates are required.", payload: null };
    }
    if (formState.endDateOnly < formState.startDateOnly) {
      return { error: "End date must be on or after start date.", payload: null };
    }
    startDateKey = formState.startDateOnly;
    startPayload = `${formState.startDateOnly}T00:00:00`;
    endPayload = `${formState.endDateOnly}T23:59:59`;
  } else {
    if (!formState.startDateTime || !formState.endDateTime) {
      return { error: "Start and end date/time are required.", payload: null };
    }
    if (formState.endDateTime < formState.startDateTime) {
      return { error: "End time must be after or equal to start time.", payload: null };
    }
    startDateKey = formState.startDateTime.slice(0, 10);
    startPayload =
      formState.startDateTime.length === 16
        ? `${formState.startDateTime}:00`
        : formState.startDateTime;
    endPayload =
      formState.endDateTime.length === 16
        ? `${formState.endDateTime}:00`
        : formState.endDateTime;
  }

  const basePayload = {
    title: trimmedTitle,
    description: (formState.description || "").trim() || null,
    start_at: startPayload,
    end_at: endPayload,
    all_day: allDay,
    color_tag: formState.colorTag || "sage",
    category: (formState.category || "").trim() || null,
  };

  if (editScope === "this_occurrence") {
    if (!occurrenceDate) {
      return {
        error: "Original occurrence date is required when editing a single occurrence.",
        payload: null,
      };
    }
    return {
      error: "",
      payload: {
        ...basePayload,
        scope: "this_occurrence",
        occurrence_date: occurrenceDate,
      },
    };
  }

  const frequency = formState.recurrenceFrequency || "none";
  if (frequency === "none") {
    const nonePayload = {
      ...basePayload,
      recurrence_frequency: "none",
      recurrence_interval: 1,
      recurrence_days_of_week: null,
      recurrence_end_date: null,
      recurrence_count: null,
    };
    if (editScope === "all_events") {
      nonePayload.scope = "all_events";
    }
    return { error: "", payload: nonePayload };
  }

  const intervalRaw = String(formState.recurrenceInterval ?? "").trim();
  const intervalNum = Number(intervalRaw);
  if (!intervalRaw || !Number.isInteger(intervalNum) || intervalNum < 1 || intervalNum > 365) {
    return {
      error: "Repeat interval must be a whole number between 1 and 365.",
      payload: null,
    };
  }

  const endDate = (formState.recurrenceEndDate || "").trim() || null;
  if (endDate && endDate < startDateKey) {
    return {
      error: "Recurrence end date must be on or after the event start date.",
      payload: null,
    };
  }

  const countRaw = String(formState.recurrenceCount ?? "").trim();
  let countNum = null;
  if (countRaw) {
    countNum = Number(countRaw);
    if (!Number.isInteger(countNum) || countNum < 1 || countNum > 1000) {
      return {
        error: "Occurrence count must be a whole number between 1 and 1000.",
        payload: null,
      };
    }
  }

  const daysOfWeek =
    frequency === "weekly" ? normalizeWeekdays(formState.recurrenceDaysOfWeek) : [];

  const payload = {
    ...basePayload,
    recurrence_frequency: frequency,
    recurrence_interval: intervalNum,
    recurrence_days_of_week: frequency === "weekly" && daysOfWeek.length > 0 ? daysOfWeek : null,
    recurrence_end_date: endDate,
    recurrence_count: countNum,
  };

  if (editScope === "all_events") {
    payload.scope = "all_events";
  }

  return { error: "", payload };
}

export function resolveRecurringEditTarget({ expandedOccurrence, masterEvent, scope }) {
  if (scope === "this_occurrence") {
    return {
      initialEvent: expandedOccurrence,
      editScope: "this_occurrence",
      occurrenceDate: expandedOccurrence.occurrence_date,
    };
  }
  return {
    initialEvent: masterEvent,
    editScope: "all_events",
    occurrenceDate: null,
  };
}

export function getEventInstanceKey(ev) {
  if (!ev) return "";
  return `${ev.id}-${ev.occurrence_date || ev.start_at}`;
}

export function buildRescheduledDateRange({
  sourceStartAt,
  sourceEndAt,
  allDay = false,
  targetDateKey,
  userTimezone = "UTC",
}) {
  if (!targetDateKey || !addCalendarDays(targetDateKey, 0)) {
    return { error: "Destination date is invalid.", start_at: null, end_at: null };
  }

  const sourceStartDateKey = getDateKeyInZone(sourceStartAt, userTimezone);
  const sourceEndDateKey = getDateKeyInZone(sourceEndAt, userTimezone);
  const rawSpan = diffCalendarDays(sourceStartDateKey, sourceEndDateKey);
  if (rawSpan === null) {
    return { error: "Unable to determine source event dates.", start_at: null, end_at: null };
  }

  const spanDays = Math.max(0, rawSpan);
  const newEndDateKey = addCalendarDays(targetDateKey, spanDays);
  if (!newEndDateKey) {
    return { error: "Destination date is out of range.", start_at: null, end_at: null };
  }

  if (allDay) {
    return {
      error: "",
      sourceStartDateKey,
      targetDateKey,
      spanDays,
      start_at: `${targetDateKey}T00:00:00`,
      end_at: `${newEndDateKey}T23:59:59`,
    };
  }

  const startLocal = toLocalDateTimeInput(sourceStartAt, userTimezone);
  const endLocal = toLocalDateTimeInput(sourceEndAt, userTimezone);
  const startTime = startLocal.length >= 16 ? startLocal.slice(11, 16) : "09:00";
  const endTime = endLocal.length >= 16 ? endLocal.slice(11, 16) : "10:00";

  return {
    error: "",
    sourceStartDateKey,
    targetDateKey,
    spanDays,
    start_at: `${targetDateKey}T${startTime}:00`,
    end_at: `${newEndDateKey}T${endTime}:00`,
  };
}

export function buildMoveEventPayload({
  event,
  masterEvent = null,
  targetDateKey,
  scope = null,
  userTimezone = "UTC",
}) {
  if (!event) {
    return { error: "No event selected.", isNoop: false, payload: null };
  }
  if (!targetDateKey || !addCalendarDays(targetDateKey, 0)) {
    return { error: "Please select a valid destination date.", isNoop: false, payload: null };
  }

  const sourceStartDateKey = getDateKeyInZone(event.start_at, userTimezone);
  if (sourceStartDateKey === targetDateKey) {
    return { error: "", isNoop: true, payload: null };
  }

  if (!event.is_recurring) {
    const ranged = buildRescheduledDateRange({
      sourceStartAt: event.start_at,
      sourceEndAt: event.end_at,
      allDay: Boolean(event.all_day),
      targetDateKey,
      userTimezone,
    });
    if (ranged.error) {
      return { error: ranged.error, isNoop: false, payload: null };
    }
    return {
      error: "",
      isNoop: false,
      payload: {
        start_at: ranged.start_at,
        end_at: ranged.end_at,
        all_day: Boolean(event.all_day),
      },
    };
  }

  if (scope === "this_occurrence") {
    if (!event.occurrence_date) {
      return {
        error: "Original occurrence date is missing for this recurring event.",
        isNoop: false,
        payload: null,
      };
    }
    const ranged = buildRescheduledDateRange({
      sourceStartAt: event.start_at,
      sourceEndAt: event.end_at,
      allDay: Boolean(event.all_day),
      targetDateKey,
      userTimezone,
    });
    if (ranged.error) {
      return { error: ranged.error, isNoop: false, payload: null };
    }
    return {
      error: "",
      isNoop: false,
      payload: {
        start_at: ranged.start_at,
        end_at: ranged.end_at,
        all_day: Boolean(event.all_day),
        scope: "this_occurrence",
        occurrence_date: event.occurrence_date,
      },
    };
  }

  if (scope === "all_events") {
    if (!masterEvent) {
      return {
        error: "Master series details are required to move the entire series.",
        isNoop: false,
        payload: null,
      };
    }
    const deltaDays = diffCalendarDays(sourceStartDateKey, targetDateKey);
    const masterStartDateKey = getDateKeyInZone(masterEvent.start_at, userTimezone);
    const shiftedMasterDateKey =
      deltaDays !== null ? addCalendarDays(masterStartDateKey, deltaDays) : "";
    if (!shiftedMasterDateKey) {
      return {
        error: "Unable to calculate shifted series start date.",
        isNoop: false,
        payload: null,
      };
    }

    const ranged = buildRescheduledDateRange({
      sourceStartAt: masterEvent.start_at,
      sourceEndAt: masterEvent.end_at,
      allDay: Boolean(masterEvent.all_day),
      targetDateKey: shiftedMasterDateKey,
      userTimezone,
    });
    if (ranged.error) {
      return { error: ranged.error, isNoop: false, payload: null };
    }

    return {
      error: "",
      isNoop: false,
      payload: {
        start_at: ranged.start_at,
        end_at: ranged.end_at,
        all_day: Boolean(masterEvent.all_day),
        scope: "all_events",
        recurrence_frequency: masterEvent.recurrence_frequency,
        recurrence_interval: masterEvent.recurrence_interval,
        recurrence_days_of_week: masterEvent.recurrence_days_of_week ?? null,
        recurrence_end_date: masterEvent.recurrence_end_date ?? null,
        recurrence_count: masterEvent.recurrence_count ?? null,
      },
    };
  }

  return { error: "Recurrence scope is required.", isNoop: false, payload: null };
}

export function applyOptimisticEventMove(events, { event, targetDateKey, userTimezone = "UTC" }) {
  if (!Array.isArray(events) || !event || !targetDateKey) return events || [];
  const sourceDateKey = getDateKeyInZone(event.start_at, userTimezone);
  const deltaDays = diffCalendarDays(sourceDateKey, targetDateKey);
  if (deltaDays === null || deltaDays === 0) return events;

  const targetKey = getEventInstanceKey(event);
  return events.map((item) => {
    if (getEventInstanceKey(item) !== targetKey) return item;
    const itemStart = new Date(item.start_at);
    const itemEnd = new Date(item.end_at);
    if (Number.isNaN(itemStart.getTime()) || Number.isNaN(itemEnd.getTime())) return item;
    const shiftedStart = new Date(itemStart.getTime() + deltaDays * 86400000).toISOString();
    const shiftedEnd = new Date(itemEnd.getTime() + deltaDays * 86400000).toISOString();
    return {
      ...item,
      start_at: shiftedStart,
      end_at: shiftedEnd,
      is_exception: item.is_recurring ? true : item.is_exception,
    };
  });
}
