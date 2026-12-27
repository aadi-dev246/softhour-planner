import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchOptInBudgetSummary,
  getBudgetWidgetDisplayModel,
  getWellnessCardState,
  getYearMonthFromDateKey,
  hideBudgetOverviewWithRollback,
} from "./dashboardHelpers.js";

test("getWellnessCardState derives water, check-in status, and mindfulness without mood content", () => {
  const empty = getWellnessCardState({});
  assert.equal(empty.waterMl, 0);
  assert.equal(empty.waterGoal, 2000);
  assert.equal(empty.hasMoodCheckin, false);
  assert.equal(empty.moodStatusLabel, "Not checked in yet");
  assert.equal(empty.mindfulnessMinutes, 0);
  assert.equal(empty.breathingSessions, 0);

  const active = getWellnessCardState({
    water_today_ml: 750,
    daily_water_goal_ml: 2500,
    wellness_today: {
      has_mood_checkin: true,
      mindfulness_minutes_today: 5,
      breathing_sessions_today: 2,
    },
  });
  assert.equal(active.waterPct, 30);
  assert.equal(active.remainingMl, 1750);
  assert.equal(active.moodStatusLabel, "Checked in");
  assert.equal("moodLevel" in active, false);
  assert.equal("journalNote" in active, false);
});

test("fetchOptInBudgetSummary makes zero requests when disabled and fetches using resolved date when enabled", async () => {
  let called = 0;
  const mockGetSummary = async (params) => {
    called += 1;
    return { params, total_income: "5000.00" };
  };

  const disabledRes = await fetchOptInBudgetSummary({
    showBudgetOnDashboard: false,
    dateKey: "2026-12-24",
    getBudgetSummary: mockGetSummary,
  });
  assert.equal(disabledRes.skipped, true);
  assert.equal(disabledRes.data, null);
  assert.equal(called, 0);

  assert.deepEqual(getYearMonthFromDateKey("2026-12-24"), { year: 2026, month: 12 });

  const enabledRes = await fetchOptInBudgetSummary({
    showBudgetOnDashboard: true,
    dateKey: "2026-12-24",
    getBudgetSummary: mockGetSummary,
  });
  assert.equal(enabledRes.skipped, false);
  assert.equal(called, 1);
  assert.deepEqual(enabledRes.data.params, { year: 2026, month: 12 });
});

test("hideBudgetOverviewWithRollback clears budget state and rolls back preference on API error", async () => {
  let currentPrefs = { theme: "light", show_budget_on_dashboard: true };
  let cleared = false;

  const failRes = await hideBudgetOverviewWithRollback({
    currentPreferences: currentPrefs,
    applyPreferences: (next) => {
      currentPrefs = next;
    },
    clearBudgetState: () => {
      cleared = true;
    },
    updatePreferencesApi: async () => {
      throw new Error("Network failure");
    },
  });
  assert.equal(failRes.ok, false);
  assert.equal(cleared, true);
  assert.equal(currentPrefs.show_budget_on_dashboard, true);

  const okRes = await hideBudgetOverviewWithRollback({
    currentPreferences: currentPrefs,
    applyPreferences: (next) => {
      currentPrefs = next;
    },
    clearBudgetState: () => {
      cleared = true;
    },
    updatePreferencesApi: async (payload) => ({
      ...currentPrefs,
      ...payload,
    }),
  });
  assert.equal(okRes.ok, true);
  assert.equal(currentPrefs.show_budget_on_dashboard, false);
});

test("getBudgetWidgetDisplayModel formats high-level aggregates only and handles unconfigured/negative net expenses", () => {
  const model = getBudgetWidgetDisplayModel({
    currency: "USD",
    total_income: "4000.00",
    gross_expenses: "0.00",
    total_refunds: "50.00",
    total_expenses: "-50.00",
    monthly_savings_contributed: "500.00",
    available_after_expenses_and_savings: "3550.00",
    overall_budget_limit: "0.00",
    budget_utilization_percent: null,
    is_over_budget: false,
    recent_transactions: [{ id: 1, description: "Secret tx" }],
  });

  assert.equal(model.hasActivity, true);
  assert.equal(model.hasConfiguredLimit, false);
  assert.equal(model.netExpenseCredit, true);
  assert.ok(model.incomeDisplay.includes("$4,000.00"));
  assert.equal("recent_transactions" in model, false);
});
