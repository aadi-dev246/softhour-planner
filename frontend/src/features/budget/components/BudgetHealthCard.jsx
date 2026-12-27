import { AlertTriangle, CheckCircle2, Target } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import {
  clampProgressPercent,
  formatMoneyDisplay,
  isNegativeDecimal,
  isPositiveDecimal,
  isZeroDecimal,
} from "../utils/currency";

export function BudgetHealthCard({ summary, onManageBudgets }) {
  const currency = summary.currency || "INR";
  const hasOverallBudget = !isZeroDecimal(summary.overall_budget_limit);
  const hasSpending = isPositiveDecimal(summary.total_expenses);
  const netCredit = isNegativeDecimal(summary.total_expenses);

  if (!hasOverallBudget) {
    return (
      <EmptyState
        icon={Target}
        title="No monthly budget set"
        description={
          hasSpending
            ? `You have ${formatMoneyDisplay(summary.total_expenses, currency)} in net spending this month without an overall limit configured.`
            : "Set a gentle monthly spending limit and category targets when you are ready."
        }
        action={
          onManageBudgets && (
            <Button variant="secondary" size="sm" onClick={onManageBudgets}>
              Plan monthly budgets
            </Button>
          )
        }
      />
    );
  }

  const progressValue = clampProgressPercent(summary.budget_utilization_percent);
  const isOver = Boolean(summary.is_over_budget);
  const remainingNeg =
    summary.remaining_budget !== null && isNegativeDecimal(summary.remaining_budget);

  return (
    <Card className="flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Monthly Budget Health
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Net spending tracked against your overall monthly limit
            </p>
          </div>
          {isOver ? (
            <Badge variant="danger">
              <AlertTriangle className="h-3.5 w-3.5" />
              Over budget
            </Badge>
          ) : (
            <Badge variant="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Within limit
            </Badge>
          )}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 rounded-md border border-border-soft bg-surface-muted/45 p-3.5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Allocated
            </p>
            <p className="mt-1 font-display text-base font-semibold text-ink sm:text-lg">
              {formatMoneyDisplay(summary.overall_budget_limit, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Net Spent
            </p>
            <p className="mt-1 font-display text-base font-semibold text-ink sm:text-lg">
              {formatMoneyDisplay(summary.total_expenses, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              {remainingNeg ? "Over By" : "Remaining"}
            </p>
            <p
              className={`mt-1 font-display text-base font-semibold sm:text-lg ${
                remainingNeg ? "text-danger" : "text-success"
              }`}
            >
              {summary.remaining_budget !== null
                ? formatMoneyDisplay(
                    remainingNeg
                      ? summary.remaining_budget.replace("-", "")
                      : summary.remaining_budget,
                    currency
                  )
                : "—"}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-ink-secondary">
              {netCredit ? "Net credit from refunds" : "Utilization"}
            </span>
            <span className="font-medium text-ink">
              {summary.budget_utilization_percent !== null
                ? `${summary.budget_utilization_percent}%`
                : "—"}
            </span>
          </div>
          <ProgressBar
            value={progressValue}
            max={100}
            tone={isOver ? "danger" : progressValue >= 85 ? "warning" : "accent"}
            ariaLabel="Overall monthly budget utilization"
          />
        </div>
      </div>

      {onManageBudgets && (
        <div className="mt-4 flex justify-end">
          <Button variant="ghost" size="sm" onClick={onManageBudgets}>
            Adjust budgets
          </Button>
        </div>
      )}
    </Card>
  );
}
