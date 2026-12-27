import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, RefreshCw } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useTheme } from "../../../context/ThemeContext";
import {
  formatMoneyDisplay,
  isZeroDecimal,
  toChartPlotValue,
} from "../utils/currency";

function MoneySeriesTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-md border border-border-soft bg-surface px-3 py-2 text-xs shadow-float">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      {payload.map((entry) => {
        const rawKey = `${entry.dataKey}_raw`;
        const rawVal = row?.[rawKey] ?? entry.value;
        return (
          <p key={entry.dataKey} className="text-ink-secondary">
            <span className="font-medium text-ink">{entry.name}:</span>{" "}
            {formatMoneyDisplay(rawVal, currency)}
          </p>
        );
      })}
    </div>
  );
}

function CategoryPieTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-md border border-border-soft bg-surface px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-ink">{item.category_name}</p>
      <p className="text-ink-secondary">
        Net spent: {formatMoneyDisplay(item.net_spent, currency)}
        {item.share_percent ? ` (${item.share_percent}%)` : ""}
      </p>
      {item.allocated_amount && (
        <p className="text-ink-muted">
          Allocated: {formatMoneyDisplay(item.allocated_amount, currency)}
        </p>
      )}
    </div>
  );
}

export default function BudgetAnalyticsCharts({
  analytics,
  summary,
  months = 6,
  onChangeMonths,
  loading = false,
  error = "",
  onRetry,
}) {
  const { reducedMotion } = useTheme();
  const animate = !reducedMotion;

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading financial analytics">
        <Card>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-4 h-64 w-full" />
        </Card>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <Skeleton className="h-5 w-44" />
            <Skeleton className="mt-4 h-56 w-full" />
          </Card>
          <Card>
            <Skeleton className="h-5 w-44" />
            <Skeleton className="mt-4 h-56 w-full" />
          </Card>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-ink">Could not load financial analytics</p>
          <p className="mt-0.5 text-xs text-ink-secondary">{error}</p>
        </div>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        )}
      </Card>
    );
  }

  const currency = analytics?.currency || summary?.currency || "INR";
  const series = analytics?.series || [];
  const breakdown = analytics?.category_breakdown || [];
  const categoryBudgets = summary?.category_budgets || [];

  const hasSeriesData = series.some(
    (pt) =>
      !isZeroDecimal(pt.income) ||
      !isZeroDecimal(pt.expenses) ||
      !isZeroDecimal(pt.refunds) ||
      !isZeroDecimal(pt.savings_contributed) ||
      !isZeroDecimal(pt.budget_limit)
  );

  const chartSeries = series.map((pt) => ({
    label: pt.label,
    income: toChartPlotValue(pt.income),
    income_raw: pt.income,
    expenses: toChartPlotValue(pt.expenses),
    expenses_raw: pt.expenses,
    savings_contributed: toChartPlotValue(pt.savings_contributed),
    savings_contributed_raw: pt.savings_contributed,
    budget_limit: toChartPlotValue(pt.budget_limit),
    budget_limit_raw: pt.budget_limit,
    net_cash_flow: toChartPlotValue(pt.net_cash_flow),
    net_cash_flow_raw: pt.net_cash_flow,
  }));

  const categoryComparisonData = categoryBudgets.map((cb) => ({
    name: cb.category_name,
    allocated: cb.allocated_amount ? toChartPlotValue(cb.allocated_amount) : 0,
    allocated_raw: cb.allocated_amount || "0.00",
    spent: toChartPlotValue(cb.spent_amount),
    spent_raw: cb.spent_amount,
  }));

  const pieData = breakdown.map((item) => ({
    ...item,
    value: toChartPlotValue(item.net_spent),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Financial Trends & Analytics
          </h2>
          <p className="text-xs text-ink-secondary">
            Historical cash flow, budget adherence, and category spending from your recorded entries
          </p>
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Analytics range">
          {[3, 6, 12].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onChangeMonths(m)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                months === m
                  ? "bg-accent text-white"
                  : "border border-border-soft bg-surface text-ink-secondary hover:text-ink"
              }`}
            >
              {m} Months
            </button>
          ))}
        </div>
      </div>

      {!hasSeriesData && breakdown.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No financial analytics data yet"
          description="Record income, expenses, budgets, or savings contributions to view multi-month trends and category breakdowns."
        />
      ) : (
        <>
          {/* Income vs Net Expenses vs Savings */}
          <Card>
            <h3 className="font-display text-base font-semibold text-ink">
              Income, Net Expenses & Savings Contributions
            </h3>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Savings goal contributions are plotted separately from net expenses.
            </p>
            <div className="mt-4 h-72 w-full" aria-label="Income, expenses, and savings chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-soft)" />
                  <XAxis dataKey="label" tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }} />
                  <YAxis tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }} />
                  <Tooltip content={<MoneySeriesTooltip currency={currency} />} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="income"
                    name="Income"
                    fill="var(--color-success)"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={animate}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Net Expenses"
                    fill="var(--color-warning)"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={animate}
                  />
                  <Bar
                    dataKey="savings_contributed"
                    name="Savings"
                    fill="var(--color-water)"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={animate}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Budget vs Actual */}
            <Card>
              <h3 className="font-display text-base font-semibold text-ink">
                Monthly Budget vs Actual Spending
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Overall monthly limits compared against net expenses
              </p>
              <div className="mt-4 h-64 w-full" aria-label="Budget versus actual chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-soft)" />
                    <XAxis dataKey="label" tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }} />
                    <YAxis tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }} />
                    <Tooltip content={<MoneySeriesTooltip currency={currency} />} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="budget_limit"
                      name="Monthly Budget"
                      fill="var(--color-accent-secondary)"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={animate}
                    />
                    <Bar
                      dataKey="expenses"
                      name="Net Spent"
                      fill="var(--color-accent)"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={animate}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Net Cash Flow Trend */}
            <Card>
              <h3 className="font-display text-base font-semibold text-ink">
                Net Cash Flow Trend
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Monthly income minus net expenses over time
              </p>
              <div className="mt-4 h-64 w-full" aria-label="Net cash flow trend chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-soft)" />
                    <XAxis dataKey="label" tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }} />
                    <YAxis tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }} />
                    <ReferenceLine y={0} stroke="var(--color-border-soft)" strokeDasharray="4 4" />
                    <Tooltip content={<MoneySeriesTooltip currency={currency} />} />
                    <Line
                      type="monotone"
                      dataKey="net_cash_flow"
                      name="Net Cash Flow"
                      stroke="var(--color-accent)"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "var(--color-accent)" }}
                      isAnimationActive={animate}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Category Breakdown Donut */}
            <Card>
              <h3 className="font-display text-base font-semibold text-ink">
                Category Spending Share
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Categories with positive net spending in {summary?.year}-{String(summary?.month || 1).padStart(2, "0")}
              </p>
              {pieData.length === 0 ? (
                <p className="mt-6 text-xs text-ink-muted">
                  No positive net category spending recorded for this month.
                </p>
              ) : (
                <div className="mt-4 h-64 w-full" aria-label="Category spending donut chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="category_name"
                        innerRadius={55}
                        outerRadius={88}
                        paddingAngle={2}
                        isAnimationActive={animate}
                      >
                        {pieData.map((entry) => (
                          <Cell
                            key={entry.category_id}
                            fill={entry.category_color || "var(--color-accent)"}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<CategoryPieTooltip currency={currency} />} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Category Planned vs Actual */}
            <Card>
              <h3 className="font-display text-base font-semibold text-ink">
                Category Planned vs Actual
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Allocated category limits compared against actual net spending
              </p>
              {categoryComparisonData.length === 0 ? (
                <p className="mt-6 text-xs text-ink-muted">
                  No category allocations or spending recorded for this month.
                </p>
              ) : (
                <div className="mt-4 h-64 w-full" aria-label="Category planned versus actual chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={categoryComparisonData}
                      margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-soft)" />
                      <XAxis dataKey="name" tick={{ fill: "var(--color-ink-muted)", fontSize: 11 }} />
                      <YAxis tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }} />
                      <Tooltip content={<MoneySeriesTooltip currency={currency} />} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="allocated"
                        name="Allocated"
                        fill="var(--color-accent-secondary)"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={animate}
                      />
                      <Bar
                        dataKey="spent"
                        name="Net Spent"
                        fill="var(--color-warning)"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={animate}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
