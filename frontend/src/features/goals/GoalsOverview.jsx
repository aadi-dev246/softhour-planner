import { Archive, CheckCircle2, Compass, Sparkles, Target } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Skeleton } from "../../components/ui/Skeleton";
import { HORIZON_LABEL_MAP } from "./goalsHelpers";

export function GoalsOverview({ summary, loading = false }) {
  if (loading && !summary) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }

  if (!summary) return null;

  const nextGoal = summary.next_target_goal;

  return (
    <section
      aria-label="Goals overview"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <Card padding="compact">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-ink-muted">Active Goals</span>
          <Target className="h-4 w-4 text-accent" strokeWidth={1.75} />
        </div>
        <p className="mt-2 font-display text-2xl font-semibold text-ink">
          {summary.active_goals}
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          {summary.average_active_progress_pct}% average progress
        </p>
      </Card>

      <Card padding="compact">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-ink-muted">Completed Goals</span>
          <CheckCircle2 className="h-4 w-4 text-success" strokeWidth={1.75} />
        </div>
        <p className="mt-2 font-display text-2xl font-semibold text-ink">
          {summary.completed_goals}
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          {summary.total_goals} total tracked
        </p>
      </Card>

      <Card padding="compact">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-ink-muted">Archived</span>
          <Archive className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
        </div>
        <p className="mt-2 font-display text-2xl font-semibold text-ink">
          {summary.archived_goals}
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          {summary.vision_board_items} vision board{" "}
          {summary.vision_board_items === 1 ? "card" : "cards"}
        </p>
      </Card>

      <Card padding="compact">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-ink-muted">Next Target Date</span>
          {nextGoal ? (
            <Compass className="h-4 w-4 text-warning" strokeWidth={1.75} />
          ) : (
            <Sparkles className="h-4 w-4 text-accent" strokeWidth={1.75} />
          )}
        </div>
        {nextGoal ? (
          <>
            <p className="mt-2 truncate font-display text-base font-semibold text-ink">
              {nextGoal.title}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {nextGoal.target_date} · {HORIZON_LABEL_MAP[nextGoal.horizon] || nextGoal.horizon} ·{" "}
              {nextGoal.progress_pct}%
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 font-display text-base font-semibold text-ink">
              No dated target
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Add a target date to highlight your next horizon.
            </p>
          </>
        )}
      </Card>
    </section>
  );
}
