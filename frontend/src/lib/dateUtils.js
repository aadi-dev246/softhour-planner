export function formatDisplayDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function getGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function getTodayInTimeZone(timeZone = "UTC", now = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }
}

export function getDateKeyInZone(isoString, timeZone = "UTC") {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "";
  return getTodayInTimeZone(timeZone, parsed);
}

export function formatTimeInZone(isoString, timeZone = "UTC", timeFormat = "12h") {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: timeFormat !== "24h",
  }).format(parsed);
}

export function toLocalDateTimeInput(isoString, timeZone = "UTC") {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(parsed);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

export function formatDateKey(year, monthIndexZeroBased, day) {
  const mm = String(monthIndexZeroBased + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function parseDateKeyStrict(dateKey) {
  if (typeof dateKey !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, utcMs: utc.getTime() };
}

export function addCalendarDays(dateKey, days) {
  const parsed = parseDateKeyStrict(dateKey);
  if (!parsed || !Number.isInteger(days)) return "";
  const shifted = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return formatDateKey(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate()
  );
}

export function diffCalendarDays(startDateKey, endDateKey) {
  const start = parseDateKeyStrict(startDateKey);
  const end = parseDateKeyStrict(endDateKey);
  if (!start || !end) return null;
  return Math.round((end.utcMs - start.utcMs) / 86400000);
}

export function getMonthGridDays(year, monthIndexZeroBased, weekStartDay = "monday") {
  const firstOfMonth = new Date(year, monthIndexZeroBased, 1);
  const daysInMonth = new Date(year, monthIndexZeroBased + 1, 0).getDate();
  const jsDay = firstOfMonth.getDay(); // 0=Sun..6=Sat

  const leadingEmpty =
    weekStartDay === "sunday" ? jsDay : (jsDay + 6) % 7;

  const cells = [];
  for (let i = 0; i < leadingEmpty; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      day,
      dateKey: formatDateKey(year, monthIndexZeroBased, day),
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function getMonthQueryBounds(year, monthIndexZeroBased) {
  const startDate = formatDateKey(year, monthIndexZeroBased, 1);
  const lastDay = new Date(year, monthIndexZeroBased + 1, 0).getDate();
  const endDate = formatDateKey(year, monthIndexZeroBased, lastDay);
  return {
    start: `${startDate}T00:00:00`,
    end: `${endDate}T23:59:59`,
  };
}

export function getWeekDays(anchorDateKey, weekStartDay = "monday") {
  const parsed = parseDateKeyStrict(anchorDateKey);
  if (!parsed) return [];
  const utcDate = new Date(parsed.utcMs);
  const jsDay = utcDate.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromStart =
    weekStartDay === "sunday" ? jsDay : (jsDay + 6) % 7;
  const startKey = addCalendarDays(anchorDateKey, -offsetFromStart);
  const days = [];
  for (let i = 0; i < 7; i += 1) {
    const dateKey = addCalendarDays(startKey, i);
    const d = parseDateKeyStrict(dateKey);
    const dt = new Date(d.utcMs);
    days.push({
      dateKey,
      day: dt.getUTCDate(),
      weekdayShort: new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        timeZone: "UTC",
      }).format(dt),
      monthShort: new Intl.DateTimeFormat("en-US", {
        month: "short",
        timeZone: "UTC",
      }).format(dt),
    });
  }
  return days;
}

export function getWeekQueryBounds(anchorDateKey, weekStartDay = "monday") {
  const days = getWeekDays(anchorDateKey, weekStartDay);
  if (days.length === 0) {
    return { start: `${anchorDateKey}T00:00:00`, end: `${anchorDateKey}T23:59:59` };
  }
  return {
    start: `${days[0].dateKey}T00:00:00`,
    end: `${days[6].dateKey}T23:59:59`,
  };
}
