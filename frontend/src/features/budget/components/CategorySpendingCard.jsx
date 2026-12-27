import { Layers } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import {
  clampProgressPercent,
  formatMoneyDisplay,
  isNegativeDecimal,
  isPositiveDecimal,
} from "../utils/currency";

export function CategorySpendingCard({ summary }) {
  const currency = summary.currency || "INR";
  const rows = summary.category_budgets || [];

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Layers}
        title="No category activity yet"
        description="Category spending and budget allocations for this month will appear here once transactions or category limits are recorded."
      />
    );
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Category Spending & Allocations
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Net category expenses (refunds deducted) compared against monthly allocations
          </p>
        </div>
        {isPositiveDecimal(summary.total_refunds) && (
          <Badge variant="water">Includes refund deductions</Badge>
        )}
      </div>

      <ul className="mt-4 space-y-4">
        {rows.map((cat) => {
          const hasAlloc = cat.allocated_amount !== null;
          const isOver = Boolean(cat.is_over_budget);
          const netCredit = isNegativeDecimal(cat.spent_amount);
          const progressValue = hasAlloc
            ? clampProgressPercent(cat.utilization_percent)
            : 0;

          return (
            <li
              key={cat.category_id}
              className="rounded-md border border-border-soft bg-surface-muted/30 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: cat.category_color || "#6D8B74" }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium text-ink">
                    {cat.category_name}
                  </span>
                  {cat.is_archived && <Badge variant="neutral">Archived</Badge>}
                  {!hasAlloc && <Badge variant="neutral">Unbudgeted</Badge>}
                  {isOver && <Badge variant="danger">Over budget</Badge>}
                  {netCredit && <Badge variant="water">Net credit</Badge>}
                </div>

                <div className="text-right text-xs sm:text-sm">
                  <span className="font-semibold text-ink">
                    {formatMoneyDisplay(cat.spent_amount, currency)}
                  </span>
                  {hasAlloc && (
                    <span className="text-ink-muted">
                      {" "}
                      / {formatMoneyDisplay(cat.allocated_amount, currency)}
                    </span>
                  )}
                </div>
              </div>

              {hasAlloc ? (
                <div className="mt-2.5">
                  <ProgressBar
                    value={progressValue}
                    max={100}
                    height="sm"
                    tone={isOver ? "danger" : progressValue >= 85 ? "warning" : "accent"}
                    ariaLabel={`${cat.category_name} budget utilization`}
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-secondary">
                    <span>
                      {cat.utilization_percent !== null
                        ? `${cat.utilization_percent}% used`
                        : "No limit set"}
                    </span>
                    <span>
                      {cat.remaining_amount !== null
                        ? isNegativeDecimal(cat.remaining_amount)
                          ? `Over by ${formatMoneyDisplay(
                              cat.remaining_amount.replace("-", ""),
                              currency
                            )}`
                          : `${formatMoneyDisplay(cat.remaining_amount, currency)} left`
                        : ""}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-ink-muted">
                  Tracked without a monthly category limit.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
