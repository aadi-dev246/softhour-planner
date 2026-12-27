import { Calendar, Clock, Trash2 } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Checkbox } from "../../components/ui/Checkbox";
import { formatEstimatedDuration } from "./taskHelpers";

const PRIORITY_BADGE = {
  high: { label: "High", variant: "warning" },
  medium: { label: "Medium", variant: "sage" },
  low: { label: "Low", variant: "neutral" },
};

export function TaskRow({
  task,
  goalTitle = "",
  busy = false,
  onToggleComplete,
  onOpenDetail,
  onRequestDelete,
}) {
  const isDone = task.status === "done";
  const badge = PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.medium;

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 transition-colors ${
        isDone
          ? "border-border-soft/70 bg-surface-muted/45"
          : "border-border-soft bg-surface hover:bg-surface-muted/40"
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Checkbox
          checked={isDone}
          onChange={() => !busy && onToggleComplete(task)}
          ariaLabel={`Mark "${task.title}" as ${isDone ? "to do" : "done"}`}
        />

        <button
          type="button"
          onClick={() => onOpenDetail(task)}
          className="min-w-0 flex-1 text-left focus-visible:outline-none"
        >
          <p
            className={`truncate text-sm font-medium ${
              isDone ? "text-ink-muted line-through" : "text-ink"
            }`}
          >
            {task.title}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            {task.due_date && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {task.due_date}
                {task.due_time ? ` · ${task.due_time.slice(0, 5)}` : ""}
              </span>
            )}
            {task.category && <span>· {task.category}</span>}
            {task.estimated_minutes != null && (
              <span className="inline-flex items-center gap-1">
                · <Clock className="h-3 w-3" />
                {formatEstimatedDuration(task.estimated_minutes)}
              </span>
            )}
            {goalTitle && <span className="text-accent">· Goal: {goalTitle}</span>}
            {task.status === "in_progress" && (
              <span className="text-accent">· In Progress</span>
            )}
          </div>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Badge variant={badge.variant}>{badge.label}</Badge>
        <button
          type="button"
          onClick={() => onRequestDelete(task)}
          aria-label={`Delete ${task.title}`}
          className="rounded-sm p-1.5 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
