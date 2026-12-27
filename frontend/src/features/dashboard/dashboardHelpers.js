import {
  clampProgressPercent,
  formatMoneyDisplay,
  isNegativeDecimal,
  isZeroDecimal,
} from "../budget/utils/currency.js";

export function getYearMonthFromDateKey(dateKey) {
  const [y, m] = String(dateKey || "").split("-");
  const year = Number.parseInt(y, 10);
  const month = Number.parseInt(m, 10);
  return {
    year: Number.isInteger(year) ? year : 2026,
    month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : 1,
  };
}

/**
 * Derive non-sensitive Wellness summary state for HomeDashboardPage.
 * Never exposes mood_level, journal_note, or emotion_tags.
 */
export function getWellnessCardState(summary) {
  const waterMl = summary?.water_today_ml ?? 0;
  const waterGoal = summary?.daily_water_goal_ml || 2000;
  const waterPct = Math.min(100, Math.round((waterMl / waterGoal) * 100));
  const remainingMl = Math.max(0, waterGoal - waterMl);

  const wellness = summary?.wellness_today || {};
  const hasMoodCheckin = Boolean(wellness.has_mood_checkin);
  const mindfulnessMinutes = Number(wellness.mindfulness_minutes_today ?? 0);
  const breathingSessions = Number(wellness.breathing_sessions_today ?? 0);

  return {
    waterMl,
    waterGoal,
    waterPct,
    remainingMl,
    hasMoodCheckin,
    moodStatusLabel: hasMoodCheckin ? "Checked in" : "Not checked in yet",
    mindfulnessMinutes,
    breathingSessions,
  };
}

/**
 * Fetch budget summary ONLY when showBudgetOnDashboard is explicitly true.
 */
export async function fetchOptInBudgetSummary({
  showBudgetOnDashboard,
  dateKey,
  getBudgetSummary,
}) {
  if (!showBudgetOnDashboard) {
    return { skipped: true, data: null };
  }
  const { year, month } = getYearMonthFromDateKey(dateKey);
  const data = await getBudgetSummary({ year, month });
  return { skipped: false, data };
}

/**
 * Persist hiding the budget overview widget with optimistic state clearing and rollback on error.
 */
export async function hideBudgetOverviewWithRollback({
  currentPreferences,
  applyPreferences,
  clearBudgetState,
  updatePreferencesApi,
}) {
  const previousPrefs = { ...(currentPreferences || {}) };
  const optimisticPrefs = {
    ...previousPrefs,
    show_budget_on_dashboard: false,
  };

  applyPreferences(optimisticPrefs);
  clearBudgetState();

  try {
    const persisted = await updatePreferencesApi({ show_budget_on_dashboard: false });
    applyPreferences(persisted);
    return { ok: true, preferences: persisted };
  } catch (err) {
    applyPreferences(previousPrefs);
    return { ok: false, error: err };
  }
}

/**
 * Project BudgetSummaryOut into high-level aggregates only (no transaction descriptions/notes).
 */
export function getBudgetWidgetDisplayModel(budgetSummary) {
  if (!budgetSummary) return null;
  const currency = budgetSummary.currency || "INR";
  const hasConfiguredLimit = !isZeroDecimal(budgetSummary.overall_budget_limit);
  const hasActivity =
    !isZeroDecimal(budgetSummary.total_income) ||
    !isZeroDecimal(budgetSummary.gross_expenses) ||
    !isZeroDecimal(budgetSummary.total_refunds) ||
    !isZeroDecimal(budgetSummary.monthly_savings_contributed) ||
    hasConfiguredLimit;

  return {
    currency,
    hasActivity,
    hasConfiguredLimit,
    incomeDisplay: formatMoneyDisplay(budgetSummary.total_income, currency),
    expensesDisplay: formatMoneyDisplay(budgetSummary.total_expenses, currency),
    savingsDisplay: formatMoneyDisplay(budgetSummary.monthly_savings_contributed, currency),
    availableDisplay: formatMoneyDisplay(
      budgetSummary.available_after_expenses_and_savings,
      currency
    ),
    netExpenseCredit: isNegativeDecimal(budgetSummary.total_expenses),
    utilizationPercent: budgetSummary.budget_utilization_percent,
    utilizationBarValue: clampProgressPercent(budgetSummary.budget_utilization_percent),
    isOverBudget: Boolean(budgetSummary.is_over_budget),
  };
}
