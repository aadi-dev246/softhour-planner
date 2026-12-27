import { getDateKeyInZone } from "../../lib/dateUtils.js";

function getPythonWeekday(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || "")) return 0;
  const jsDay = new Date(`${dateKey}T12:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7; // 0=Mon..6=Sun
}

function getMinutesInZone(isoString, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(isoString));
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return (hour === 24 ? 0 : hour) * 60 + minute;
  } catch {
    return 0;
  }
}

function formatHHMM(totalMinutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function hasSlotConflict(dayTimedEvents, startMin, endMin, userTimezone) {
  return dayTimedEvents.some((ev) => {
    const evStart = getMinutesInZone(ev.start_at, userTimezone);
    const evEnd = Math.max(evStart + 15, getMinutesInZone(ev.end_at, userTimezone));
    return startMin < evEnd && endMin > evStart;
  });
}

function pickOpenSlot(dayTimedEvents, candidateStarts, durationMin, userTimezone) {
  for (const startMin of candidateStarts) {
    const endMin = startMin + durationMin;
    if (!hasSlotConflict(dayTimedEvents, startMin, endMin, userTimezone)) {
      return { startMin, endMin };
    }
  }
  return null;
}

export function isHabitScheduledForDate(habit, dateKey) {
  if (!habit || habit.is_archived) return false;
  if (habit.frequency_type === "daily") return true;
  if (habit.frequency_type === "custom_days") {
    const weekday = getPythonWeekday(dateKey);
    return Array.isArray(habit.custom_days) && habit.custom_days.includes(weekday);
  }
  return true;
}

export function buildSchedulingSuggestions({
  dateKey,
  events = [],
  habits = [],
  userPreferences = null,
  dismissedIds = [],
  userTimezone = "UTC",
}) {
  const dismissed = new Set(dismissedIds);
  const dayTimedEvents = events.filter((ev) => {
    if (ev.all_day) return false;
    const startKey = getDateKeyInZone(ev.start_at, userTimezone);
    const endKey = getDateKeyInZone(ev.end_at, userTimezone);
    return startKey <= dateKey && dateKey <= endKey;
  });

  const suggestions = [];

  // 1. Habit scheduling suggestions (from scheduled, incomplete habits)
  const scheduledHabits = habits.filter(
    (h) => isHabitScheduledForDate(h, dateKey) && !h.completed_on_date
  );
  const habitCandidateSlots = [
    [8 * 60, 12 * 60 + 30, 18 * 60 + 30],
    [9 * 60 + 30, 14 * 60, 19 * 60 + 30],
    [10 * 60 + 30, 16 * 60, 20 * 60 + 15],
  ];

  const usedSlots = [];
  for (let i = 0; i < Math.min(scheduledHabits.length, 3); i += 1) {
    const habit = scheduledHabits[i];
    const id = `habit:${habit.id}:${dateKey}`;
    if (dismissed.has(id)) continue;

    // Skip if an event with matching title already exists on this day
    const alreadyScheduled = events.some(
      (ev) =>
        getDateKeyInZone(ev.start_at, userTimezone) === dateKey &&
        ev.title.toLowerCase().includes(habit.title.toLowerCase())
    );
    if (alreadyScheduled) continue;

    const slot = pickOpenSlot(
      [...dayTimedEvents, ...usedSlots],
      habitCandidateSlots[i % habitCandidateSlots.length],
      30,
      userTimezone
    );
    if (!slot) continue;

    usedSlots.push({
      start_at: `${dateKey}T${formatHHMM(slot.startMin)}:00Z`,
      end_at: `${dateKey}T${formatHHMM(slot.endMin)}:00Z`,
    });

    suggestions.push({
      id,
      kind: "habit",
      title: habit.title,
      reason:
        habit.frequency_type === "daily"
          ? "Daily habit ritual"
          : "Scheduled for this day",
      dateKey,
      startTime: formatHHMM(slot.startMin),
      endTime: formatHHMM(slot.endMin),
      colorTag: "sage",
      category: "Habit",
    });
  }

  // 2. Gentle wellness suggestions (client-side only, 0 GP, never reads private mood/sleep)
  const waterGoal = userPreferences?.daily_water_goal_ml ?? 2000;
  const wellnessTemplates = [
    {
      key: "water-break",
      title: "Hydration & Stretch Break",
      reason: `Gentle reminder toward your ${waterGoal} ml hydration goal`,
      candidates: [11 * 60, 14 * 60 + 30, 16 * 60 + 30],
      duration: 15,
      colorTag: "water",
      category: "Wellness",
    },
    {
      key: "breathing-pause",
      title: "Mindful Breathing Pause",
      reason: "A calm 15-minute reset (0 GP, optional)",
      candidates: [15 * 60 + 30, 12 * 60, 17 * 60 + 30],
      duration: 15,
      colorTag: "plum",
      category: "Wellness",
    },
    {
      key: "sleep-wind-down",
      title: "Evening Sleep Wind-Down",
      reason: "Optional screen-free buffer before rest",
      candidates: [21 * 60 + 30, 22 * 60, 20 * 60 + 45],
      duration: 30,
      colorTag: "plum",
      category: "Wellness",
    },
  ];

  for (const tpl of wellnessTemplates) {
    const id = `wellness:${tpl.key}:${dateKey}`;
    if (dismissed.has(id)) continue;

    const slot = pickOpenSlot(
      [...dayTimedEvents, ...usedSlots],
      tpl.candidates,
      tpl.duration,
      userTimezone
    );
    if (!slot) continue;

    usedSlots.push({
      start_at: `${dateKey}T${formatHHMM(slot.startMin)}:00Z`,
      end_at: `${dateKey}T${formatHHMM(slot.endMin)}:00Z`,
    });

    suggestions.push({
      id,
      kind: "wellness",
      title: tpl.title,
      reason: tpl.reason,
      dateKey,
      startTime: formatHHMM(slot.startMin),
      endTime: formatHHMM(slot.endMin),
      colorTag: tpl.colorTag,
      category: tpl.category,
    });
  }

  return suggestions;
}
