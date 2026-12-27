import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Check,
  Droplets,
  Heart,
  Leaf,
  Minus,
  Pencil,
  Plus,
  Sprout,
  Sun,
  Trash2,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ProgressBar } from "../../components/ui/ProgressBar";

const HABIT_ICONS = {
  leaf: Leaf,
  sprout: Sprout,
  sun: Sun,
  droplets: Droplets,
  book: BookOpen,
  heart: Heart,
};

const FREQUENCY_LABELS = {
  daily: "Daily",
  weekdays: "Weekdays",
  weekends: "Weekends",
  custom: "Custom",
};

const COLOR_BADGE = {
  sage: "sage",
  amber: "warning",
  water: "water",
  plum: "neutral",
};

export function HabitCard({
  habit,
  goalTitle = "",
  busy = false,
  onSetLog,
  onEdit,
  onArchiveToggle,
  onDelete,
}) {
  const Icon = HABIT_ICONS[habit.icon] || Leaf;
  const completed = habit.completed_on_date;
  const count = habit.completed_count_on_date;
  const target = habit.target_per_day;

  return (
    <Card className="flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
                completed
                  ? "bg-accent text-white"
                  : "bg-accent-secondary text-accent"
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h3 className="truncate font-display text-base font-semibold text-ink">
                {habit.title}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge variant={COLOR_BADGE[habit.color] || "sage"}>
                  {FREQUENCY_LABELS[habit.frequency_type] || habit.frequency_type}
                </Badge>
                {goalTitle && <Badge variant="neutral">{goalTitle}</Badge>}
                {habit.is_archived && <Badge variant="neutral">Archived</Badge>}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(habit)}
              aria-label={`Edit ${habit.title}`}
              className="rounded-sm p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onArchiveToggle(habit)}
              aria-label={habit.is_archived ? `Restore ${habit.title}` : `Archive ${habit.title}`}
              className="rounded-sm p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              {habit.is_archived ? (
                <ArchiveRestore className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onDelete(habit)}
              aria-label={`Delete ${habit.title}`}
              className="rounded-sm p-1.5 text-ink-muted hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {habit.description && (
          <p className="line-clamp-2 text-xs text-ink-secondary">
            {habit.description}
          </p>
        )}

        {/* 7-Day Non-Punitive Dot History */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span>Last 7 days</span>
            <span>{habit.total_completions} total tends</span>
          </div>
          <div className="flex items-center gap-1.5" aria-label="7-day completion history">
            {(habit.last_7_days || []).map((done, idx) => (
              <span
                key={idx}
                title={done ? "Completed" : "Rested"}
                className={`h-2.5 flex-1 rounded-full transition-colors ${
                  done ? "bg-accent" : "bg-surface-muted border border-border-soft"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Explicit Desired-State Completion Controls */}
      <div className="space-y-2.5 border-t border-border-soft pt-3">
        {target > 1 && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-ink-secondary">
              <span>Today&apos;s progress</span>
              <span className="font-medium text-ink">
                {count} / {target}
              </span>
            </div>
            <ProgressBar
              value={count}
              max={target}
              height="sm"
              tone={completed ? "success" : "accent"}
              ariaLabel={`${habit.title} progress`}
            />
          </div>
        )}

        {target === 1 ? (
          <Button
            variant={completed ? "secondary" : "primary"}
            size="sm"
            disabled={busy || habit.is_archived}
            onClick={() => onSetLog(habit, { is_completed: !completed })}
            className="w-full"
          >
            <Check className="h-4 w-4" />
            <span>
              {busy
                ? "Saving..."
                : completed
                  ? "Tended Today"
                  : "Mark Complete"}
            </span>
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || count <= 0 || habit.is_archived}
              onClick={() =>
                onSetLog(habit, { completed_count: Math.max(0, count - 1) })
              }
              aria-label={`Decrease count for ${habit.title}`}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant={completed ? "secondary" : "primary"}
              size="sm"
              disabled={busy || habit.is_archived}
              onClick={() =>
                onSetLog(habit, { completed_count: Math.min(20, count + 1) })
              }
              className="flex-1"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{completed ? `Completed (${count}/${target})` : `Log +1 (${count}/${target})`}</span>
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
