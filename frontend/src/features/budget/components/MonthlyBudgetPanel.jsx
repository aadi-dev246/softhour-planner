import { useState } from "react";
import { AlertTriangle, CheckCircle2, Pencil, Plus, RefreshCw, Target, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Skeleton } from "../../../components/ui/Skeleton";
import {
  clampProgressPercent,
  formatMoneyDisplay,
  isNegativeDecimal,
  isZeroDecimal,
} from "../utils/currency";

export function MonthlyBudgetPanel({
  monthlyBudget,
  loading = false,
  error = "",
  onRetry,
  onOpenEditor,
  onRemoveAllocation,
  monthLabel,
}) {
  const [removingCat, setRemovingCat] = useState(null);
  const [removing, setRemoving] = useState(false);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading monthly budget">
        <Card>
          <Skeleton className="h-6 w-48" />
          <Skeleton className="mt-4 h-20 w-full" />
        </Card>
        <Card>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-4 h-28 w-full" />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-ink">Could not load monthly budget</p>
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

  if (!monthlyBudget) return null;

  const currency = monthlyBudget.currency || "INR";
  const isConfigured = Boolean(monthlyBudget.is_configured);
  const overallIsZero = isZeroDecimal(monthlyBudget.overall_limit);
  const allocatedCategories = (monthlyBudget.category_budgets || []).filter(
    (c) => c.allocated_amount !== null
  );
  const unbudgetedCategories = (monthlyBudget.category_budgets || []).filter(
    (c) => c.allocated_amount === null
  );
  const hasAnyActivity =
    isConfigured ||
    allocatedCategories.length > 0 ||
    unbudgetedCategories.length > 0 ||
    !isZeroDecimal(monthlyBudget.total_spent);

  const handleConfirmRemove = async () => {
    if (!removingCat) return;
    setRemoving(true);
    try {
      await onRemoveAllocation(removingCat.category_id);
      setRemovingCat(null);
    } finally {
      setRemoving(false);
    }
  };

  if (!hasAnyActivity) {
    return (
      <EmptyState
        icon={Target}
        title={`No budget configured for ${monthLabel}`}
        description="Create an overall monthly limit and category allocations to gently guide your spending."
        action={
          <Button size="sm" onClick={() => onOpenEditor(null)}>
            <Plus className="h-4 w-4" />
            Create monthly budget
          </Button>
        }
      />
    );
  }

  const overallProgress = clampProgressPercent(monthlyBudget.utilization_percent);
  const overallRemainingNeg =
    monthlyBudget.remaining_overall !== null &&
    isNegativeDecimal(monthlyBudget.remaining_overall);

  return (
    <div className="space-y-6">
      {/* Overall Monthly Budget Card */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                Monthly Budget · {monthLabel}
              </h2>
              {!isConfigured ? (
                <Badge variant="neutral">Not configured</Badge>
              ) : overallIsZero ? (
                <Badge variant="sage">Zero overall cap</Badge>
              ) : monthlyBudget.is_over_budget ? (
                <Badge variant="danger">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Over budget
                </Badge>
              ) : (
                <Badge variant="success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  On track
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              {isConfigured && monthlyBudget.updated_at
                ? `Last updated ${String(monthlyBudget.updated_at).slice(0, 10)}`
                : "No overall budget saved yet — spending is still tracked below."}
            </p>
          </div>

          <Button size="sm" onClick={() => onOpenEditor(null)}>
            <Pencil className="h-3.5 w-3.5" />
            {isConfigured ? "Edit budget" : "Set budget"}
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-md border border-border-soft bg-surface-muted/40 p-3.5 sm:grid-cols-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Overall Limit
            </p>
            <p className="mt-1 font-display text-base font-semibold text-ink">
              {isConfigured
                ? formatMoneyDisplay(monthlyBudget.overall_limit, currency)
                : "Unset"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Category Total
            </p>
            <p className="mt-1 font-display text-base font-semibold text-ink">
              {formatMoneyDisplay(monthlyBudget.total_allocated, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Net Spent
            </p>
            <p className="mt-1 font-display text-base font-semibold text-ink">
              {formatMoneyDisplay(monthlyBudget.total_spent, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              {overallRemainingNeg ? "Over By" : "Remaining"}
            </p>
            <p
              className={`mt-1 font-display text-base font-semibold ${
                overallRemainingNeg ? "text-danger" : "text-success"
              }`}
            >
              {monthlyBudget.remaining_overall !== null
                ? formatMoneyDisplay(
                    overallRemainingNeg
                      ? monthlyBudget.remaining_overall.replace("-", "")
                      : monthlyBudget.remaining_overall,
                    currency
                  )
                : "—"}
            </p>
          </div>
        </div>

        {!overallIsZero && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-ink-secondary">Overall utilization</span>
              <span className="font-medium text-ink">
                {monthlyBudget.utilization_percent !== null
                  ? `${monthlyBudget.utilization_percent}%`
                  : "—"}
              </span>
            </div>
            <ProgressBar
              value={overallProgress}
              max={100}
              tone={
                monthlyBudget.is_over_budget
                  ? "danger"
                  : overallProgress >= 85
                    ? "warning"
                    : "accent"
              }
              ariaLabel="Overall monthly budget progress"
            />
          </div>
        )}
      </Card>

      {/* Allocated Categories */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-ink">
              Category Allocations
            </h3>
            <p className="text-xs text-ink-secondary">
              Per-category monthly limits compared against net expenses (refunds deducted)
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onOpenEditor(null)}>
            <Plus className="h-4 w-4" />
            Manage allocations
          </Button>
        </div>

        {allocatedCategories.length === 0 ? (
          <p className="mt-4 rounded-md border border-border-soft bg-surface-muted/35 px-3.5 py-3 text-xs text-ink-secondary">
            No category-level allocations set for {monthLabel}. Use &ldquo;Manage allocations&rdquo;
            to assign limits to specific categories.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {allocatedCategories.map((cat) => {
              const zeroAlloc = isZeroDecimal(cat.allocated_amount);
              const progressVal = clampProgressPercent(cat.utilization_percent);
              const netCredit = isNegativeDecimal(cat.spent_amount);
              const remNeg =
                cat.remaining_amount !== null && isNegativeDecimal(cat.remaining_amount);

              return (
                <li
                  key={cat.category_id}
                  className="rounded-md border border-border-soft bg-surface-muted/30 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.category_color || "#6D8B74" }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium text-ink">
                        {cat.category_name}
                      </span>
                      {cat.is_archived && <Badge variant="warning">Archived</Badge>}
                      {zeroAlloc && <Badge variant="sage">Zero limit</Badge>}
                      {cat.is_over_budget && <Badge variant="danger">Over budget</Badge>}
                      {netCredit && <Badge variant="water">Net credit</Badge>}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-ink sm:text-sm">
                        {formatMoneyDisplay(cat.spent_amount, currency)}
                        <span className="font-normal text-ink-muted">
                          {" "}
                          / {formatMoneyDisplay(cat.allocated_amount, currency)}
                        </span>
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${cat.category_name} allocation`}
                        onClick={() => setRemovingCat(cat)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger" />
                      </Button>
                    </div>
                  </div>

                  {!zeroAlloc && (
                    <div className="mt-2.5">
                      <ProgressBar
                        value={progressVal}
                        max={100}
                        height="sm"
                        tone={
                          cat.is_over_budget
                            ? "danger"
                            : progressVal >= 85
                              ? "warning"
                              : "accent"
                        }
                        ariaLabel={`${cat.category_name} allocation progress`}
                      />
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-secondary">
                        <span>
                          {cat.utilization_percent !== null
                            ? `${cat.utilization_percent}% used`
                            : "—"}
                        </span>
                        <span>
                          {cat.remaining_amount !== null
                            ? remNeg
                              ? `Over by ${formatMoneyDisplay(
                                  cat.remaining_amount.replace("-", ""),
                                  currency
                                )}`
                              : `${formatMoneyDisplay(cat.remaining_amount, currency)} remaining`
                            : ""}
                        </span>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Unbudgeted Spending */}
      {unbudgetedCategories.length > 0 && (
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-ink">
                Unbudgeted Spending
              </h3>
              <p className="text-xs text-ink-secondary">
                Categories with recorded activity this month and no category limit assigned
              </p>
            </div>
            <Badge variant="neutral">Unbudgeted</Badge>
          </div>

          <ul className="mt-4 divide-y divide-border-soft">
            {unbudgetedCategories.map((cat) => (
              <li
                key={cat.category_id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: cat.category_color || "#6D8B74" }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium text-ink">
                    {cat.category_name}
                  </span>
                  {cat.is_archived && <Badge variant="warning">Archived</Badge>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-ink">
                    {formatMoneyDisplay(cat.spent_amount, currency)}
                  </span>
                  {!cat.is_archived && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenEditor(cat.category_id)}
                    >
                      Set limit
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ConfirmDialog
        isOpen={Boolean(removingCat)}
        onClose={() => !removing && setRemovingCat(null)}
        onConfirm={handleConfirmRemove}
        loading={removing}
        title="Remove category allocation?"
        confirmLabel="Remove"
        message={
          removingCat
            ? `Remove the monthly budget limit for "${removingCat.category_name}"? Your recorded transactions in this category will remain intact.`
            : ""
        }
      />
    </div>
  );
}
