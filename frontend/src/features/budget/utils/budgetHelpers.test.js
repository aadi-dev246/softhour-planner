import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMonthlyInsights,
  getMonthLabel,
  getTransactionBadgeMeta,
  shiftYearMonth,
} from "./budgetHelpers.js";

test("shiftYearMonth handles January and December year rollovers", () => {
  assert.deepEqual(shiftYearMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(shiftYearMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.equal(getMonthLabel(2026, 12), "December 2026");
});

test("getTransactionBadgeMeta keeps refunds distinct from income", () => {
  assert.equal(getTransactionBadgeMeta("income").label, "Income");
  assert.equal(getTransactionBadgeMeta("income").prefix, "+");
  assert.equal(getTransactionBadgeMeta("refund").label, "Refund");
  assert.equal(getTransactionBadgeMeta("refund").prefix, "+");
  assert.equal(getTransactionBadgeMeta("expense").label, "Expense");
  assert.equal(getTransactionBadgeMeta("expense").prefix, "-");
});

test("buildMonthlyInsights handles negative net expenses, zero income, and missing budgets", () => {
  const negSummary = {
    currency: "INR",
    total_income: "0.00",
    gross_expenses: "0.00",
    total_refunds: "40.00",
    total_expenses: "-40.00",
    net_cash_flow: "40.00",
    monthly_savings_contributed: "0.00",
    surplus_rate: null,
    goal_contribution_rate: null,
    overall_budget_limit: "0.00",
    budget_utilization_percent: null,
    is_over_budget: false,
    category_budgets: [],
  };
  const negInsights = buildMonthlyInsights(negSummary);
  assert.ok(negInsights.some((s) => s.includes("net expense credit")));
  assert.ok(negInsights.some((s) => s.includes("No income has been recorded")));

  const noBudgetWithSpend = {
    ...negSummary,
    total_income: "5000.00",
    gross_expenses: "1200.00",
    total_refunds: "0.00",
    total_expenses: "1200.00",
    net_cash_flow: "3800.00",
    monthly_savings_contributed: "500.00",
    surplus_rate: "76.0",
    goal_contribution_rate: "10.0",
  };
  const spendInsights = buildMonthlyInsights(noBudgetWithSpend);
  assert.ok(spendInsights.some((s) => s.includes("76.0% surplus rate")));
  assert.ok(spendInsights.some((s) => s.includes("separate from expenses")));
  assert.ok(spendInsights.some((s) => s.includes("No overall monthly budget is configured")));
});

import { computeRefundAvailability, generateClientRequestId } from "./budgetHelpers.js";

test("computeRefundAvailability calculates exact remaining refundable amount across refunds", () => {
  const expense = { id: 10, type: "expense", amount: "100.00", currency: "INR" };
  const refunds = [
    { id: 21, type: "refund", related_transaction_id: 10, amount: "35.50" },
    { id: 22, type: "refund", related_transaction_id: 10, amount: "24.50" },
    { id: 23, type: "refund", related_transaction_id: 99, amount: "50.00" },
  ];

  const avail = computeRefundAvailability(expense, refunds);
  assert.equal(avail.originalAmount, "100.00");
  assert.equal(avail.alreadyRefunded, "60.00");
  assert.equal(avail.remainingRefundable, "40.00");
  assert.equal(avail.isFullyRefunded, false);

  // Editing refund 22 excludes its own amount from alreadyRefunded
  const editAvail = computeRefundAvailability(expense, refunds, 22);
  assert.equal(editAvail.alreadyRefunded, "35.50");
  assert.equal(editAvail.remainingRefundable, "64.50");

  // Unique client_request_id generation
  const id1 = generateClientRequestId();
  const id2 = generateClientRequestId();
  assert.ok(id1.length > 8);
  assert.notEqual(id1, id2);
});

import {
  DEFAULT_TRANSACTION_FILTERS,
  buildTransactionQueryParams,
  getEligibleReassignmentTargets,
  getPaginationMeta,
  hasActiveTransactionFilters,
} from "./budgetHelpers.js";

test("buildTransactionQueryParams, hasActiveTransactionFilters, and getPaginationMeta handle filters and pagination", () => {
  assert.equal(hasActiveTransactionFilters(DEFAULT_TRANSACTION_FILTERS), false);

  const customFilters = {
    ...DEFAULT_TRANSACTION_FILTERS,
    search: "coffee",
    type: "expense",
    start_date: "2026-12-01",
    end_date: "2026-12-15",
    sort: "highest_amount",
  };
  assert.equal(hasActiveTransactionFilters(customFilters), true);

  const params = buildTransactionQueryParams({
    filters: customFilters,
    selectedYm: { year: 2026, month: 12 },
    page: 2,
    pageSize: 20,
  });
  assert.equal(params.offset, 20);
  assert.equal(params.year, undefined);
  assert.equal(params.start_date, "2026-12-01");
  assert.equal(params.sort, "highest_amount");

  assert.deepEqual(getPaginationMeta(45, 2, 20), {
    page: 2,
    totalPages: 3,
    startItem: 21,
    endItem: 40,
    hasPrev: true,
    hasNext: true,
  });
});

test("getEligibleReassignmentTargets filters same-type active categories excluding self", () => {
  const cats = [
    { id: 1, name: "Coffee", type: "expense", is_archived: false },
    { id: 2, name: "Food", type: "expense", is_archived: false },
    { id: 3, name: "Old Food", type: "expense", is_archived: true },
    { id: 4, name: "Salary", type: "income", is_archived: false },
  ];
  const targets = getEligibleReassignmentTargets(cats, cats[0]);
  assert.deepEqual(
    targets.map((c) => c.id),
    [2]
  );
});

import { buildAnalyticsInsights } from "./budgetHelpers.js";

test("buildAnalyticsInsights compares against prior active month and skips empty prior months", () => {
  const summary = {
    currency: "INR",
    total_income: "10000.00",
    gross_expenses: "4000.00",
    total_refunds: "0.00",
    total_expenses: "4000.00",
    net_cash_flow: "6000.00",
    monthly_savings_contributed: "1500.00",
    surplus_rate: "60.0",
    goal_contribution_rate: "15.0",
    overall_budget_limit: "5000.00",
    budget_utilization_percent: "80.0",
    is_over_budget: false,
    category_budgets: [],
  };

  const withEmptyPrev = {
    currency: "INR",
    series: [
      { label: "Nov 2026", income: "0.00", expenses: "0.00", savings_contributed: "0.00" },
      { label: "Dec 2026", income: "10000.00", expenses: "4000.00", savings_contributed: "1500.00" },
    ],
  };
  const emptyPrevInsights = buildAnalyticsInsights(summary, withEmptyPrev);
  assert.equal(emptyPrevInsights.some((s) => s.includes("Nov 2026")), false);

  const withActivePrev = {
    currency: "INR",
    series: [
      { label: "Nov 2026", income: "8000.00", expenses: "3000.00", savings_contributed: "1000.00" },
      { label: "Dec 2026", income: "10000.00", expenses: "4000.00", savings_contributed: "1500.00" },
    ],
  };
  const activePrevInsights = buildAnalyticsInsights(summary, withActivePrev);
  assert.ok(activePrevInsights.some((s) => s.includes("higher than Nov 2026")));
  assert.ok(activePrevInsights.some((s) => s.includes("Savings goal contributions increased")));
});

import { computeSavingsGoalsSummary } from "./budgetHelpers.js";

test("computeSavingsGoalsSummary aggregates active goals with BigInt precision and ignores completed/archived", () => {
  const empty = computeSavingsGoalsSummary([], "INR");
  assert.equal(empty.activeCount, 0);
  assert.equal(empty.overallProgressPercent, "0.0");

  const goals = [
    {
      id: 1,
      status: "active",
      target_amount: "1000.00",
      saved_amount: "250.50",
      remaining_amount: "749.50",
    },
    {
      id: 2,
      status: "active",
      target_amount: "2000.00",
      saved_amount: "500.00",
      remaining_amount: "1500.00",
    },
    {
      id: 3,
      status: "completed",
      target_amount: "500.00",
      saved_amount: "500.00",
      remaining_amount: "0.00",
    },
  ];

  const summary = computeSavingsGoalsSummary(goals, "INR");
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.combinedTarget, "3000.00");
  assert.equal(summary.combinedSaved, "750.50");
  assert.equal(summary.combinedRemaining, "2249.50");
  assert.equal(summary.overallProgressPercent, "25.0");
});
