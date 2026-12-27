import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Calendar,
  CheckCircle2,
  Compass,
  Eye,
  Flag,
  Link2,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { GOAL_STATUS_MAP, HORIZON_LABEL_MAP, PRIORITY_MAP } from "./goalsHelpers";

export function GoalCard({
  goal,
  busy = false,
  onOpenDetail,
  onEdit,
  onRequestComplete,
  onRequestReopen,
  onArchiveToggle,
  onRequestDelete,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const horizonLabel = HORIZON_LABEL_MAP[goal.horizon] || goal.horizon;
  const priorityInfo = PRIORITY_MAP[goal.priority] || PRIORITY_MAP.medium;
  const statusInfo = GOAL_STATUS_MAP[goal.status] || GOAL_STATUS_MAP.active;
  const hasCover = Boolean(goal.cover_image_url) && !imgFailed;
  const linkedTotal = (goal.linked_tasks_count || 0) + (goal.linked_habits_count || 0);

  return (
    <Card className="flex flex-col justify-between gap-4 overflow-hidden">
      <div className="space-y-3">
        {hasCover ? (
          <div className="-mx-5 -mt-5 mb-3 h-32 overflow-hidden border-b border-border-soft bg-surface-muted">
            <img
              src={goal.cover_image_url}
              alt={`${goal.title} cover`}
              className="h-full w-full object-cover"
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={statusInfo.badge}>{statusInfo.label}</Badge>
          <Badge variant="neutral">{horizonLabel}</Badge>
          <Badge variant={priorityInfo.badge}>{priorityInfo.label}</Badge>
          {goal.category && <Badge variant="sage">{goal.category}</Badge>}
          {goal.is_archived && <Badge variant="warning">Archived</Badge>}
        </div>

        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold leading-snug text-ink">
            {goal.title}
          </h3>
          {goal.description && (
            <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
              {goal.description}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-muted">
              {goal.progress_mode === "milestones"
                ? `Milestones (${goal.milestones_completed}/${goal.milestones_total})`
                : "Manual progress"}
            </span>
            <span className="font-semibold text-ink">{goal.progress_pct}%</span>
          </div>
          <ProgressBar
            value={goal.progress_pct}
            max={100}
            tone={goal.status === "completed" ? "success" : "accent"}
            height="sm"
            ariaLabel={`${goal.title} progress`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          {goal.target_date && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Target: {goal.target_date}
            </span>
          )}
          {linkedTotal > 0 && (
            <span className="inline-flex items-center gap-1">
              <Link2 className="h-3.5 w-3.5" />
              {goal.linked_tasks_count} {goal.linked_tasks_count === 1 ? "task" : "tasks"} ·{" "}
              {goal.linked_habits_count} {goal.linked_habits_count === 1 ? "habit" : "habits"}
            </span>
          )}
          {!goal.target_date && linkedTotal === 0 && (
            <span className="inline-flex items-center gap-1">
              <Compass className="h-3.5 w-3.5" />
              {goal.progress_mode === "milestones" ? "Milestone-driven" : "Self-paced"}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-3">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => onOpenDetail(goal)}
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Details</span>
        </Button>

        <div className="flex flex-wrap items-center gap-1">
          {goal.status === "active" ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onRequestComplete(goal)}
              aria-label={`Complete ${goal.title}`}
              title="Mark completed (+30 GP)"
            >
              <CheckCircle2 className="h-4 w-4 text-success" />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onRequestReopen(goal)}
              aria-label={`Reopen ${goal.title}`}
              title="Reopen goal"
            >
              <RotateCcw className="h-4 w-4 text-ink-secondary" />
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => onEdit(goal)}
            aria-label={`Edit ${goal.title}`}
            title="Edit goal"
          >
            <Pencil className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => onArchiveToggle(goal)}
            aria-label={`${goal.is_archived ? "Restore" : "Archive"} ${goal.title}`}
            title={goal.is_archived ? "Restore goal" : "Archive goal"}
          >
            {goal.is_archived ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => onRequestDelete(goal)}
            aria-label={`Delete ${goal.title}`}
            title="Delete goal"
            className="text-ink-muted hover:bg-danger/10 hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
