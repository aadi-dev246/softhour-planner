import { ArrowDownLeft, ArrowUpRight, PiggyBank, Scale, Wallet } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import {
  formatMoneyDisplay,
  isNegativeDecimal,
  isPositiveDecimal,
} from "../utils/currency";

export function FinancialSummaryCards({ summary }) {
  const currency = summary.currency || "INR";
  const hasRefunds = isPositiveDecimal(summary.total_refunds);
  const netExpensesNegative = isNegativeDecimal(summary.total_expenses);
  const netCashFlowNegative = isNegativeDecimal(summary.net_cash_flow);
  const availableNegative = isNegativeDecimal(summary.available_after_expenses_and_savings);

  const cards = [
    {
      key: "income",
      label: "Total Income",
      value: formatMoneyDisplay(summary.total_income, currency),
      icon: ArrowDownLeft,
      toneClass: "bg-success/12 text-success",
      subtext: "Recorded income for this month",
    },
    {
      key: "expenses",
      label: "Net Expenses",
      value: formatMoneyDisplay(summary.total_expenses, currency),
      icon: ArrowUpRight,
      toneClass: netExpensesNegative
        ? "bg-water/15 text-water"
        : "bg-warning/15 text-warning",
      subtext: netExpensesNegative
        ? `Net credit (${formatMoneyDisplay(summary.total_refunds, currency)} refunds)`
        : hasRefunds
          ? `Gross ${formatMoneyDisplay(summary.gross_expenses, currency)} minus ${formatMoneyDisplay(summary.total_refunds, currency)} refunds`
          : "Gross expenses minus refunds",
      badge: netExpensesNegative ? { label: "Refund credit", variant: "water" } : null,
    },
    {
      key: "net-cash-flow",
      label: "Net Cash Flow",
      value: formatMoneyDisplay(summary.net_cash_flow, currency),
      icon: Scale,
      toneClass: netCashFlowNegative
        ? "bg-danger/12 text-danger"
        : "bg-accent-secondary text-accent",
      subtext:
        summary.surplus_rate !== null
          ? `${summary.surplus_rate}% surplus rate (income − expenses)`
          : "Income − expenses (no income logged)",
    },
    {
      key: "savings",
      label: "Savings Contributed",
      value: formatMoneyDisplay(summary.monthly_savings_contributed, currency),
      icon: PiggyBank,
      toneClass: "bg-water/15 text-water",
      subtext:
        summary.goal_contribution_rate !== null
          ? `${summary.goal_contribution_rate}% of income allocated to goals`
          : "Goal contributions (separate from expenses)",
    },
    {
      key: "available",
      label: "Available After Savings",
      value: formatMoneyDisplay(summary.available_after_expenses_and_savings, currency),
      icon: Wallet,
      toneClass: availableNegative
        ? "bg-danger/12 text-danger"
        : "bg-accent-secondary text-accent",
      subtext: "Net cash flow minus goal contributions",
    },
  ];

  return (
    <section aria-label="Monthly financial overview">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.key} padding="compact" className="flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                  {item.label}
                </span>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${item.toneClass}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.85} />
                </span>
              </div>
              <div className="mt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                    {item.value}
                  </p>
                  {item.badge && (
                    <Badge variant={item.badge.variant}>{item.badge.label}</Badge>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  {item.subtext}
                </p>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
