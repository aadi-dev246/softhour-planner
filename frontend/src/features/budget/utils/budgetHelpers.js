import {
  compareDecimalStrings,
  formatMoneyDisplay,
  isNegativeDecimal,
  isPositiveDecimal,
  isZeroDecimal,
  parseDecimalToMinorUnits,
  subtractDecimalStrings,
  sumDecimalStrings,
} from "./currency.js";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const PAYMENT_METHOD_LABELS = {
  cash: "Cash",
  upi: "UPI",
  debit_card: "Debit Card",
  credit_card: "Credit Card",
  net_banking: "Net Banking",
  other: "Other",
};

export function getMonthLabel(year, month) {
  const name = MONTH_NAMES[(month || 1) - 1] || "January";
  return `${name} ${year}`;
}

export function shiftYearMonth(year, month, delta) {
  const totalMonths = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export function getTransactionBadgeMeta(type) {
  if (type === "income") {
    return { label: "Income", prefix: "+", variant: "success" };
  }
  if (type === "refund") {
    return { label: "Refund", prefix: "+", variant: "water" };
  }
  return { label: "Expense", prefix: "-", variant: "neutral" };
}

export function hasAnyMonthlyActivity(summary) {
  if (!summary) return false;
  return (
    !isZeroDecimal(summary.total_income) ||
    !isZeroDecimal(summary.gross_expenses) ||
    !isZeroDecimal(summary.total_refunds) ||
    !isZeroDecimal(summary.monthly_savings_contributed) ||
    !isZeroDecimal(summary.overall_budget_limit) ||
    (summary.recent_transactions && summary.recent_transactions.length > 0)
  );
}

/**
 * Build honest, non-judgmental monthly insights from authoritative backend summary data.
 */
export function buildMonthlyInsights(summary) {
  if (!summary) return [];
  const currency = summary.currency || "INR";
  const insights = [];

  const noIncome = isZeroDecimal(summary.total_income);
  const noExpenses =
    isZeroDecimal(summary.gross_expenses) && isZeroDecimal(summary.total_refunds);
  const noBudget = isZeroDecimal(summary.overall_budget_limit);

  if (noIncome && noExpenses && isZeroDecimal(summary.monthly_savings_contributed)) {
    insights.push(
      noBudget
        ? "No transactions, savings contributions, or monthly budget have been recorded for this month yet."
        : `A monthly budget of ${formatMoneyDisplay(summary.overall_budget_limit, currency)} is set, with no spending recorded yet.`
    );
    return insights;
  }

  if (isNegativeDecimal(summary.total_expenses)) {
    insights.push(
      `Refunds (${formatMoneyDisplay(summary.total_refunds, currency)}) exceeded gross expenses this month, resulting in a net expense credit of ${formatMoneyDisplay(summary.total_expenses, currency)}.`
    );
  } else if (isPositiveDecimal(summary.total_refunds)) {
    insights.push(
      `Refunds of ${formatMoneyDisplay(summary.total_refunds, currency)} reduced gross spending (${formatMoneyDisplay(summary.gross_expenses, currency)}) to ${formatMoneyDisplay(summary.total_expenses, currency)} net.`
    );
  }

  if (noIncome) {
    insights.push(
      "No income has been recorded this month, so surplus and goal contribution rates are not calculated."
    );
  } else if (summary.surplus_rate !== null) {
    const netNegative = isNegativeDecimal(summary.net_cash_flow);
    insights.push(
      netNegative
        ? `Net cash flow is ${formatMoneyDisplay(summary.net_cash_flow, currency)} (${summary.surplus_rate}% surplus rate relative to income).`
        : `Net cash flow is ${formatMoneyDisplay(summary.net_cash_flow, currency)}, a ${summary.surplus_rate}% surplus rate before savings allocations.`
    );
  }

  if (isPositiveDecimal(summary.monthly_savings_contributed)) {
    const rateNote =
      summary.goal_contribution_rate !== null
        ? ` (${summary.goal_contribution_rate}% of monthly income)`
        : "";
    insights.push(
      `You allocated ${formatMoneyDisplay(summary.monthly_savings_contributed, currency)} toward savings goals${rateNote}; these remain separate from expenses.`
    );
  }

  if (noBudget && isPositiveDecimal(summary.total_expenses)) {
    insights.push(
      "No overall monthly budget is configured yet; spending is still tracked accurately across categories."
    );
  } else if (summary.is_over_budget) {
    insights.push(
      `Net spending has exceeded your ${formatMoneyDisplay(summary.overall_budget_limit, currency)} monthly limit (${summary.budget_utilization_percent}% used).`
    );
  }

  const overBudgetCategories = (summary.category_budgets || []).filter(
    (c) => c.is_over_budget
  );
  if (overBudgetCategories.length > 0) {
    insights.push(
      `${overBudgetCategories.length} ${
        overBudgetCategories.length === 1 ? "category is" : "categories are"
      } currently above ${overBudgetCategories.length === 1 ? "its" : "their"} allocated budget.`
    );
  }

  return insights;
}

export function generateClientRequestId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Compute original, already-refunded, and remaining refundable amounts for an expense
 * using exact BigInt minor-unit arithmetic.
 */
export function computeRefundAvailability(
  expenseTx,
  refundTransactions = [],
  excludeRefundId = null
) {
  if (!expenseTx) {
    return {
      originalAmount: "0.00",
      alreadyRefunded: "0.00",
      remainingRefundable: "0.00",
      isFullyRefunded: true,
    };
  }
  const currency = expenseTx.currency || "INR";
  const linked = refundTransactions.filter(
    (tx) =>
      tx.type === "refund" &&
      tx.related_transaction_id === expenseTx.id &&
      tx.id !== excludeRefundId
  );
  const alreadyRefunded = sumDecimalStrings(
    linked.map((tx) => tx.amount),
    currency
  );
  const remaining = subtractDecimalStrings(expenseTx.amount, alreadyRefunded, currency);
  const isFullyRefunded = compareDecimalStrings(remaining, "0.00", currency) <= 0;
  return {
    originalAmount: expenseTx.amount,
    alreadyRefunded,
    remainingRefundable: isNegativeDecimal(remaining) ? "0.00" : remaining,
    isFullyRefunded,
  };
}

export const DEFAULT_TRANSACTION_FILTERS = {
  search: "",
  type: "",
  category_id: "",
  payment_method: "",
  start_date: "",
  end_date: "",
  sort: "newest",
};

export function hasActiveTransactionFilters(filters = DEFAULT_TRANSACTION_FILTERS) {
  return Boolean(
    filters.search?.trim() ||
      filters.type ||
      filters.category_id ||
      filters.payment_method ||
      filters.start_date ||
      filters.end_date ||
      (filters.sort && filters.sort !== "newest")
  );
}

export function buildTransactionQueryParams({
  filters = DEFAULT_TRANSACTION_FILTERS,
  selectedYm,
  page = 1,
  pageSize = 20,
}) {
  const offset = Math.max(0, (page - 1) * pageSize);
  const useCustomRange = Boolean(filters.start_date || filters.end_date);
  return {
    ...(useCustomRange
      ? {
          start_date: filters.start_date || undefined,
          end_date: filters.end_date || undefined,
        }
      : {
          year: selectedYm?.year,
          month: selectedYm?.month,
        }),
    type: filters.type || undefined,
    category_id: filters.category_id || undefined,
    payment_method: filters.payment_method || undefined,
    search: filters.search?.trim() || undefined,
    sort: filters.sort || "newest",
    limit: pageSize,
    offset,
  };
}

export function getPaginationMeta(totalCount, page = 1, pageSize = 20) {
  const safeTotal = Math.max(0, Number(totalCount) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = safeTotal === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = safeTotal === 0 ? 0 : Math.min(safeTotal, safePage * pageSize);
  return {
    page: safePage,
    totalPages,
    startItem,
    endItem,
    hasPrev: safePage > 1,
    hasNext: safePage < totalPages,
  };
}

export function getEligibleReassignmentTargets(categories = [], sourceCategory) {
  if (!sourceCategory) return [];
  return categories.filter(
    (c) =>
      c.id !== sourceCategory.id &&
      c.type === sourceCategory.type &&
      !c.is_archived
  );
}

/**
 * Build deterministic, data-backed insights combining current summary and historical analytics.
 * Never compares against an empty prior month or labels rules as AI predictions.
 */
export function buildAnalyticsInsights(summary, analytics) {
  const base = buildMonthlyInsights(summary);
  if (!analytics || !Array.isArray(analytics.series) || analytics.series.length < 2) {
    return base;
  }

  const currency = summary?.currency || analytics.currency || "INR";
  const series = analytics.series;
  const current = series[series.length - 1];
  const previous = series[series.length - 2];

  const prevHasActivity =
    !isZeroDecimal(previous.income) ||
    !isZeroDecimal(previous.expenses) ||
    !isZeroDecimal(previous.savings_contributed);

  if (!prevHasActivity) {
    return base;
  }

  const extra = [];
  const expDiffCmp = compareDecimalStrings(current.expenses, previous.expenses, currency);
  if (expDiffCmp > 0) {
    const diff = subtractDecimalStrings(current.expenses, previous.expenses, currency);
    extra.push(
      `Net expenses are ${formatMoneyDisplay(diff, currency)} higher than ${previous.label} (${formatMoneyDisplay(previous.expenses, currency)}).`
    );
  } else if (expDiffCmp < 0) {
    const diff = subtractDecimalStrings(previous.expenses, current.expenses, currency);
    extra.push(
      `Net expenses are ${formatMoneyDisplay(diff, currency)} lower than ${previous.label} (${formatMoneyDisplay(previous.expenses, currency)}).`
    );
  }

  const savDiffCmp = compareDecimalStrings(
    current.savings_contributed,
    previous.savings_contributed,
    currency
  );
  if (savDiffCmp > 0) {
    const diff = subtractDecimalStrings(
      current.savings_contributed,
      previous.savings_contributed,
      currency
    );
    extra.push(
      `Savings goal contributions increased by ${formatMoneyDisplay(diff, currency)} compared to ${previous.label}.`
    );
  }

  return [...base, ...extra];
}

/**
 * Compute aggregate totals across active savings goals using exact BigInt minor-unit math.
 */
export function computeSavingsGoalsSummary(goals = [], currency = "INR") {
  const activeGoals = goals.filter((g) => g.status === "active");
  if (activeGoals.length === 0) {
    return {
      activeCount: 0,
      combinedTarget: "0.00",
      combinedSaved: "0.00",
      combinedRemaining: "0.00",
      overallProgressPercent: "0.0",
    };
  }

  const combinedTarget = sumDecimalStrings(
    activeGoals.map((g) => g.target_amount),
    currency
  );
  const combinedSaved = sumDecimalStrings(
    activeGoals.map((g) => g.saved_amount),
    currency
  );
  const combinedRemaining = sumDecimalStrings(
    activeGoals.map((g) => g.remaining_amount),
    currency
  );

  // Pure BigInt percentage scaled by 10 for 1 decimal place
  const targetMinor = activeGoals.reduce(
    (acc, g) => acc + parseDecimalToMinorUnits(g.target_amount, currency),
    0n
  );
  let overallProgressPercent = "0.0";
  if (targetMinor > 0n) {
    const savedMinor = activeGoals.reduce(
      (acc, g) => acc + parseDecimalToMinorUnits(g.saved_amount, currency),
      0n
    );
    const tenths = (savedMinor * 1000n + targetMinor / 2n) / targetMinor;
    const clampedTenths = tenths > 1000n ? 1000n : tenths < 0n ? 0n : tenths;
    overallProgressPercent = `${(clampedTenths / 10n).toString()}.${(
      clampedTenths % 10n
    ).toString()}`;
  }

  return {
    activeCount: activeGoals.length,
    combinedTarget,
    combinedSaved,
    combinedRemaining,
    overallProgressPercent,
  };
}
