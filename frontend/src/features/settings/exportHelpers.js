export const EXPORT_CSV_MODULES = [
  { value: "tasks", label: "Tasks (tasks.csv)" },
  { value: "habits", label: "Habits (habits.csv)" },
  { value: "habit_logs", label: "Habit Logs (habit_logs.csv)" },
  { value: "calendar_events", label: "Calendar Events (calendar_events.csv)" },
  { value: "calendar_exceptions", label: "Calendar Exceptions (calendar_exceptions.csv)" },
  { value: "budget_categories", label: "Budget Categories (budget_categories.csv)" },
  { value: "budget_transactions", label: "Budget Transactions (budget_transactions.csv)" },
  { value: "monthly_budgets", label: "Monthly Budgets (monthly_budgets.csv)" },
  { value: "category_budgets", label: "Category Budgets (category_budgets.csv)" },
  { value: "savings_goals", label: "Savings Goals (savings_goals.csv)" },
  { value: "savings_contributions", label: "Savings Contributions (savings_contributions.csv)" },
  { value: "books", label: "Books (books.csv)" },
  { value: "reading_progress_logs", label: "Reading Progress Logs (reading_progress_logs.csv)" },
  { value: "book_quotes", label: "Book Quotes (book_quotes.csv)" },
  { value: "goals", label: "Goals (goals.csv)" },
  { value: "goal_milestones", label: "Goal Milestones (goal_milestones.csv)" },
  { value: "vision_board_items", label: "Vision Board Items (vision_board_items.csv)" },
  { value: "water_logs", label: "Water Logs (water_logs.csv)" },
  { value: "mood_entries", label: "Mood Entries (mood_entries.csv)" },
  { value: "breathing_sessions", label: "Breathing Sessions (breathing_sessions.csv)" },
  { value: "sleep_logs", label: "Sleep Logs (sleep_logs.csv)" },
  { value: "garden_items", label: "Garden Items (garden_items.csv)" },
  { value: "garden_achievements", label: "Garden Achievements (garden_achievements.csv)" },
  { value: "garden_point_events", label: "Garden Point Events (garden_point_events.csv)" },
];

const VALID_MODULE_SET = new Set(EXPORT_CSV_MODULES.map((m) => m.value));

export function isValidExportCsvModule(moduleName) {
  return typeof moduleName === "string" && VALID_MODULE_SET.has(moduleName);
}

export function extractFilenameFromContentDisposition(headerValue, fallbackFilename) {
  if (!headerValue || typeof headerValue !== "string") {
    return fallbackFilename;
  }

  // RFC 5987 filename*=UTF-8''...
  const starMatch = headerValue.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\r\n]+)/i);
  let candidate = "";
  if (starMatch && starMatch[1]) {
    candidate = starMatch[1].trim().replace(/^["']|["']$/g, "");
    try {
      candidate = decodeURIComponent(candidate);
    } catch {
      // Keep raw candidate if URI decoding fails
    }
  } else {
    const quotedMatch = headerValue.match(/filename\s*=\s*"([^"\r\n]+)"/i);
    if (quotedMatch && quotedMatch[1]) {
      candidate = quotedMatch[1].trim();
    } else {
      const unquotedMatch = headerValue.match(/filename\s*=\s*([^;\r\n]+)/i);
      if (unquotedMatch && unquotedMatch[1]) {
        candidate = unquotedMatch[1].trim().replace(/^["']|["']$/g, "");
      }
    }
  }

  // Strip any path traversal or unsafe characters
  const sanitized = candidate.split(/[\\/]/).pop()?.trim() || "";
  if (!sanitized || sanitized === "." || sanitized === "..") {
    return fallbackFilename;
  }
  return sanitized;
}

export function triggerBlobDownload({ blob, filename }) {
  if (
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    typeof document === "undefined"
  ) {
    throw new Error("Browser download APIs are unavailable.");
  }

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = "none";

  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }
  return filename;
}
