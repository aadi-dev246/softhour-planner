import { useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Pencil,
  RotateCcw,
  Sprout,
  Trash2,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Drawer } from "../../components/ui/Drawer";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { Skeleton } from "../../components/ui/Skeleton";
import { MilestoneList } from "./MilestoneList";
import { GOAL_STATUS_MAP, HORIZON_LABEL_MAP, PRIORITY_MAP } from "./goalsHelpers";

export function GoalDetailDrawer({
  goal,
  isOpen,
  loading = false,
  busy = false,
  onClose,
  onEdit,
  onRequestComplete,
  onRequestReopen,
  onArchiveToggle,
  onRequestDelete,
  onCreateMilestone,
  onUpdateMilestone,
  onReorderMilestones,
  onRequestDeleteMilestone,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [goal?.id, goal?.cover_image_url]);

  const statusInfo = GOAL_STATUS_MAP[goal?.status] || GOAL_STATUS_MAP.active;
  const priorityInfo = PRIORITY_MAP[goal?.priority] || PRIORITY_MAP.medium;
  const horizonLabel = goal ? HORIZON_LABEL_MAP[goal.horizon] || goal.horizon : "";

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={goal ? goal.title : "Goal Details"}
    >
      {loading && !goal ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : goal ? (
        <div className="space-y-5">
          {goal.cover_image_url && !imgFailed && (
            <div className="h-40 overflow-hidden rounded-md border border-border-soft bg-surface-muted">
              <img
                src={goal.cover_image_url}
                alt={`${goal.title} cover`}
                className="h-full w-full object-cover"
                onError={() => setImgFailed(true)}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={statusInfo.badge}>{statusInfo.label}</Badge>
            <Badge variant="neutral">{horizonLabel}</Badge>
            <Badge variant={priorityInfo.badge}>{priorityInfo.label}</Badge>
            {goal.category && <Badge variant="sage">{goal.category}</Badge>}
            {goal.is_archived && <Badge variant="warning">Archived</Badge>}
          </div>

          {goal.description && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
              {goal.description}
            </p>
          )}

          <div className="space-y-2 rounded-md border border-border-soft bg-surface-muted/40 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-secondary">
                {goal.progress_mode === "milestones"
                  ? "Milestone-driven progress"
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
            {(goal.start_date || goal.target_date || goal.completed_at) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-ink-muted">
                {goal.start_date && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    Start: {goal.start_date}
                  </span>
                )}
                {goal.target_date && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    Target: {goal.target_date}
                  </span>
                )}
                {goal.completed_at && (
                  <span className="inline-flex items-center gap-1 text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed: {goal.completed_at}
                  </span>
                )}
              </div>
            )}
          </div>

          <MilestoneList
            milestones={goal.milestones || []}
            busy={busy}
            onCreateMilestone={onCreateMilestone}
            onUpdateMilestone={onUpdateMilestone}
            onReorderMilestones={onReorderMilestones}
            onRequestDeleteMilestone={onRequestDeleteMilestone}
          />

          <div className="space-y-2 border-t border-border-soft pt-4">
            <h3 className="text-sm font-semibold text-ink">
              Linked Tasks ({goal.linked_tasks?.length || 0})
            </h3>
            {!goal.linked_tasks || goal.linked_tasks.length === 0 ? (
              <p className="text-xs text-ink-muted">
                No tasks linked yet. Link any task from the Tasks page.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {goal.linked_tasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-md bg-surface-muted/50 px-3 py-2 text-xs"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <CheckSquare className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span
                        className={`truncate ${
                          task.status === "done" ? "text-ink-muted line-through" : "text-ink"
                        }`}
                      >
                        {task.title}
                      </span>
                    </span>
                    <Badge variant={task.status === "done" ? "success" : "neutral"}>
                      {task.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2 border-t border-border-soft pt-4">
            <h3 className="text-sm font-semibold text-ink">
              Linked Habits ({goal.linked_habits?.length || 0})
            </h3>
            {!goal.linked_habits || goal.linked_habits.length === 0 ? (
              <p className="text-xs text-ink-muted">
                No habits linked yet. Link any habit from the Habits page.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {goal.linked_habits.map((habit) => (
                  <li
                    key={habit.id}
                    className="flex items-center justify-between gap-2 rounded-md bg-surface-muted/50 px-3 py-2 text-xs"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <Sprout className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span className="truncate text-ink">{habit.title}</span>
                    </span>
                    <Badge variant="sage">{habit.frequency_type}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {goal.status === "active" ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => onRequestComplete(goal)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Complete (+30 GP)</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => onRequestReopen(goal)}
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Reopen</span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => onEdit(goal)}
              >
                <Pencil className="h-4 w-4" />
                <span>Edit</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => onArchiveToggle(goal)}
              >
                {goal.is_archived ? (
                  <>
                    <ArchiveRestore className="h-4 w-4" />
                    <span>Restore</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" />
                    <span>Archive</span>
                  </>
                )}
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={busy}
              onClick={() => onRequestDelete(goal)}
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </Button>
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
