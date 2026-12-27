import { useState } from "react";
import {
  Archive,
  CheckCircle2,
  GraduationCap,
  Home,
  Pencil,
  PiggyBank,
  Plane,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Sprout,
  Trash2,
} from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Skeleton } from "../../../components/ui/Skeleton";
import { computeSavingsGoalsSummary } from "../utils/budgetHelpers";
import { clampProgressPercent, formatMoneyDisplay } from "../utils/currency";

const ICON_MAP = {
  "piggy-bank": PiggyBank,
  sprout: Sprout,
  shield: Shield,
  home: Home,
  plane: Plane,
  "graduation-cap": GraduationCap,
};

export function SavingsGoalsPanel({
  goals = [],
  currency = "INR",
  loading = false,
  error = "",
  onRetry,
  onCreateGoalClick,
  onEditGoalClick,
  onToggleArchiveGoal,
  onDeleteGoalConfirm,
  onOpenContributions,
}) {
  const [deletingGoal, setDeletingGoal] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading savings goals">
        <Card>
          <Skeleton className="h-6 w-48" />
          <Skeleton className="mt-4 h-16 w-full" />
        </Card>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <Skeleton className="h-32 w-full" />
          </Card>
          <Card>
            <Skeleton className="h-32 w-full" />
          </Card>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-ink">Could not load savings goals</p>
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

  const summary = computeSavingsGoalsSummary(goals, currency);
  const overallProgress = clampProgressPercent(summary.overallProgressPercent);

  const handleConfirmDelete = async () => {
    if (!deletingGoal) return;
    setDeleteLoading(true);
    try {
      await onDeleteGoalConfirm(deletingGoal);
      setDeletingGoal(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Savings Goals
          </h2>
          <p className="text-xs text-ink-secondary">
            Gentle, self-paced milestones kept separate from ordinary expenses
          </p>
        </div>
        <Button size="sm" onClick={onCreateGoalClick}>
          <Plus className="h-4 w-4" />
          New savings goal
        </Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title="No savings goals yet"
          description="Create a calm savings milestone for an emergency buffer, travel, or personal project."
          action={
            <Button size="sm" onClick={onCreateGoalClick}>
              <Plus className="h-4 w-4" />
              Create your first goal
            </Button>
          }
        />
      ) : (
        <>
          {/* Active Goals Aggregate Summary */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-ink">
                Active Goals Overview
              </h3>
              <Badge variant="water">
                {summary.activeCount} active {summary.activeCount === 1 ? "goal" : "goals"}
              </Badge>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-md border border-border-soft bg-surface-muted/40 p-3.5 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Combined Target
                </p>
                <p className="mt-1 font-display text-base font-semibold text-ink">
                  {formatMoneyDisplay(summary.combinedTarget, currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Contributed
                </p>
                <p className="mt-1 font-display text-base font-semibold text-water">
                  {formatMoneyDisplay(summary.combinedSaved, currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Remaining
                </p>
                <p className="mt-1 font-display text-base font-semibold text-ink">
                  {formatMoneyDisplay(summary.combinedRemaining, currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Overall Progress
                </p>
                <p className="mt-1 font-display text-base font-semibold text-ink">
                  {summary.overallProgressPercent}%
                </p>
              </div>
            </div>

            <div className="mt-3">
              <ProgressBar
                value={overallProgress}
                max={100}
                tone="water"
                ariaLabel="Combined active savings goals progress"
              />
            </div>
          </Card>

          {/* Individual Goal Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {goals.map((goal) => {
              const Icon = ICON_MAP[goal.icon] || PiggyBank;
              const progressVal = clampProgressPercent(goal.progress_percent);
              const isCompleted = goal.status === "completed";
              const isArchived = goal.status === "archived";

              return (
                <Card key={goal.id} className="flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-white"
                          style={{ backgroundColor: goal.color || "#6D8B74" }}
                        >
                          <Icon className="h-5 w-5" strokeWidth={1.75} />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-semibold text-ink">
                              {goal.name}
                            </h3>
                            <Badge
                              variant={
                                isCompleted ? "success" : isArchived ? "warning" : "water"
                              }
                            >
                              {isCompleted && <CheckCircle2 className="h-3 w-3" />}
                              {isCompleted
                                ? "Completed"
                                : isArchived
                                  ? "Archived"
                                  : "Active"}
                            </Badge>
                          </div>
                          {goal.target_date && (
                            <p className="mt-0.5 text-xs text-ink-muted">
                              Target date: {goal.target_date}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Edit goal ${goal.name}`}
                          onClick={() => onEditGoalClick(goal)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={
                            isArchived
                              ? `Restore goal ${goal.name}`
                              : `Archive goal ${goal.name}`
                          }
                          onClick={() => onToggleArchiveGoal(goal)}
                        >
                          {isArchived ? (
                            <RotateCcw className="h-3.5 w-3.5 text-success" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete goal ${goal.name}`}
                          onClick={() => setDeletingGoal(goal)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink">
                          {formatMoneyDisplay(goal.saved_amount, goal.currency)}
                          <span className="font-normal text-ink-muted">
                            {" "}
                            / {formatMoneyDisplay(goal.target_amount, goal.currency)}
                          </span>
                        </span>
                        <span className="font-medium text-ink">
                          {goal.progress_percent}%
                        </span>
                      </div>
                      <ProgressBar
                        value={progressVal}
                        max={100}
                        tone={isCompleted ? "success" : "water"}
                        ariaLabel={`${goal.name} progress`}
                      />
                      <p className="mt-1.5 text-xs text-ink-secondary">
                        Remaining: {formatMoneyDisplay(goal.remaining_amount, goal.currency)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end border-t border-border-soft pt-3">
                    <Button
                      variant={isArchived ? "ghost" : "secondary"}
                      size="sm"
                      onClick={() => onOpenContributions(goal)}
                    >
                      {goal.status === "active"
                        ? "Add / View contributions"
                        : "View contributions"}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={Boolean(deletingGoal)}
        onClose={() => !deleteLoading && setDeletingGoal(null)}
        onConfirm={handleConfirmDelete}
        loading={deleteLoading}
        title="Delete savings goal?"
        message={
          deletingGoal
            ? `Delete "${deletingGoal.name}" and its contribution history? Your ordinary income and expense transactions will remain untouched.`
            : ""
        }
      />
    </div>
  );
}
