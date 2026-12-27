import { Link } from "react-router-dom";
import { ArrowRight, Target } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Skeleton } from "../../../components/ui/Skeleton";
import {
  HORIZON_LABEL_MAP,
  sanitizeDashboardGoalsSummary,
} from "../../goals/goalsHelpers";

export function GoalsPreviewCard({
  summary = null,
  loading = false,
  error = "",
  onRetry,
}) {
  const safeSummary = sanitizeDashboardGoalsSummary(summary);
  const nextGoal = safeSummary?.next_target_goal || null;

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-accent" strokeWidth={1.75} />
          <h2 className="font-display text-lg font-semibold text-ink">
            Goals &amp; Vision
          </h2>
        </div>
        {safeSummary && (
          <Badge variant="sage">
            {safeSummary.active_goals} active
          </Badge>
        )}
      </div>

      {loading && !safeSummary ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          <span>{error}</span>
          {onRetry && (
            <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      ) : safeSummary && safeSummary.active_goals === 0 ? (
        <p className="text-xs text-ink-secondary">
          {safeSummary.completed_goals > 0
            ? `${safeSummary.completed_goals} completed goal(s). Set a new intention whenever you feel ready.`
            : "No active goals yet. Define a gentle milestone or pin inspiration on your Vision Board."}
        </p>
      ) : safeSummary ? (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-muted">Average active progress</span>
              <span className="font-semibold text-ink">
                {safeSummary.average_active_progress_pct}%
              </span>
            </div>
            <ProgressBar
              value={safeSummary.average_active_progress_pct}
              max={100}
              tone="accent"
              height="sm"
              ariaLabel="Average active goal progress"
            />
          </div>

          {nextGoal && (
            <div className="space-y-1 rounded-md border border-border-soft bg-surface-muted/40 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-sm font-medium text-ink">{nextGoal.title}</p>
                <span className="shrink-0 text-[11px] font-medium text-ink-secondary">
                  {nextGoal.progress_pct}%
                </span>
              </div>
              <p className="text-[11px] text-ink-muted">
                {HORIZON_LABEL_MAP[nextGoal.horizon] || nextGoal.horizon}
                {nextGoal.target_date ? ` · Target ${nextGoal.target_date}` : ""}
              </p>
            </div>
          )}

          <p className="text-[11px] text-ink-muted">
            {safeSummary.completed_goals} completed · {safeSummary.vision_board_items} vision{" "}
            {safeSummary.vision_board_items === 1 ? "card" : "cards"}
          </p>
        </div>
      ) : null}

      <Link
        to="/goals"
        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
      >
        <span>Open Goals &amp; Vision</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </Card>
  );
}
