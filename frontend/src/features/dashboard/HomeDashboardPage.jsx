import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Droplets,
  Leaf,
  Plus,
  Sparkles,
  Sprout,
} from "lucide-react";
import { GardenTreeSvg } from "../../assets/illustrations/GardenTreeSvg";
import { MeadowBannerSvg } from "../../assets/illustrations/MeadowBannerSvg";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Checkbox } from "../../components/ui/Checkbox";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { Skeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import {
  formatDisplayDate,
  formatTimeInZone,
  getGreeting,
  getTodayInTimeZone,
} from "../../lib/dateUtils";
import { getPageTransition } from "../../lib/motion";
import { goalsApi } from "../goals/goalsApi";
import { habitsApi } from "../habits/habitsApi";
import { readingApi } from "../reading/readingApi";
import { tasksApi } from "../tasks/tasksApi";
import { formatEstimatedDuration } from "../tasks/taskHelpers";
import { wellnessApi } from "../wellness/api/wellnessApi";
import { GoalsPreviewCard } from "./components/GoalsPreviewCard";
import { ReadingPreviewCard } from "./components/ReadingPreviewCard";
import { migrateLegacyWaterForUser } from "../wellness/utils/waterMigration";
import { BudgetOverviewWidget } from "./components/BudgetOverviewWidget";
import { WellnessSummaryCard } from "./components/WellnessSummaryCard";
import { dashboardApi } from "./dashboardApi";

const LazyWeeklyConsistencyChart = lazy(() =>
  import("./WeeklyConsistencyChart")
);

const PRIORITY_BADGE = {
  high: { label: "High", variant: "warning" },
  medium: { label: "Medium", variant: "sage" },
  low: { label: "Low", variant: "neutral" },
};

const WATER_STEP_ML = 250;

export function HomeDashboardPage() {
  const { reducedMotion } = useTheme();
  const { user } = useAuth();
  const { addToast, notifyGardenAward } = useToast();

  const userTimezone = user?.preferences?.timezone || "UTC";
  const todayKey = useMemo(() => getTodayInTimeZone(userTimezone), [userTimezone]);

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyTaskId, setBusyTaskId] = useState(null);
  const [busyHabitId, setBusyHabitId] = useState(null);
  const [busyWater, setBusyWater] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState("");
  const [quickAddBusy, setQuickAddBusy] = useState(false);
  const [quickAddError, setQuickAddError] = useState("");

  const [readingSummary, setReadingSummary] = useState(null);
  const [readingLoading, setReadingLoading] = useState(true);
  const [readingError, setReadingError] = useState("");

  const [goalsSummary, setGoalsSummary] = useState(null);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [goalsError, setGoalsError] = useState("");

  const loadGoalsSummary = useCallback(async () => {
    setGoalsLoading(true);
    setGoalsError("");
    try {
      const data = await goalsApi.getSummary();
      setGoalsSummary(data);
    } catch (err) {
      setGoalsError(err.message || "Unable to load goals summary.");
    } finally {
      setGoalsLoading(false);
    }
  }, []);

  const loadReadingSummary = useCallback(async () => {
    setReadingLoading(true);
    setReadingError("");
    try {
      const data = await readingApi.getSummary();
      setReadingSummary(data);
    } catch (err) {
      setReadingError(err.message || "Unable to load reading summary.");
    } finally {
      setReadingLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await dashboardApi.getSummary(todayKey);
      setSummary(data);
    } catch (err) {
      setError(err.message || "Unable to load dashboard summary.");
    } finally {
      setLoading(false);
    }
  }, [todayKey]);

  const handleQuickAddTask = useCallback(
    async (e) => {
      e.preventDefault();
      if (quickAddBusy) return;
      const trimmed = quickTaskTitle.trim();
      if (!trimmed) {
        setQuickAddError("Please enter a task title.");
        return;
      }
      setQuickAddBusy(true);
      setQuickAddError("");
      try {
        await tasksApi.createTask({
          title: trimmed,
          due_date: todayKey,
        });
        setQuickTaskTitle("");
        await loadSummary();
        addToast({
          title: "Task added",
          description: `"${trimmed}" scheduled for today.`,
          variant: "success",
        });
      } catch (err) {
        setQuickAddError(err.message || "Unable to add task.");
      } finally {
        setQuickAddBusy(false);
      }
    },
    [quickAddBusy, quickTaskTitle, todayKey, loadSummary, addToast]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      if (user?.id) {
        try {
          await migrateLegacyWaterForUser(user.id, wellnessApi);
        } catch {
          // Non-fatal: legacy keys remain in localStorage for retry
        }
      }
      if (active) {
        await Promise.all([loadSummary(), loadReadingSummary(), loadGoalsSummary()]);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [user?.id, loadSummary, loadReadingSummary, loadGoalsSummary]);

  const handleCompleteTask = async (task) => {
    if (busyTaskId === task.id) return;
    setBusyTaskId(task.id);
    try {
      const updated = await tasksApi.updateTask(task.id, { status: "done" });
      notifyGardenAward(updated.garden_award);
      await loadSummary();
    } catch (err) {
      setError(err.message || "Unable to complete task.");
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleToggleHabit = async (habit) => {
    if (busyHabitId === habit.id) return;
    setBusyHabitId(habit.id);
    try {
      const res = await habitsApi.setHabitLog(habit.id, {
        date: summary?.date || todayKey,
        is_completed: !habit.completed_on_date,
      });
      notifyGardenAward(res.garden_award);
      await loadSummary();
    } catch (err) {
      setError(err.message || "Unable to update habit.");
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleAddWater = async () => {
    if (busyWater) return;
    setBusyWater(true);
    setError("");
    try {
      await wellnessApi.addWater({
        amount_ml: WATER_STEP_ML,
        date: summary?.date || todayKey,
      });
      addToast({ title: `+${WATER_STEP_ML} ml logged`, tone: "sage" });
      await loadSummary();
    } catch (err) {
      setError(err.message || "Unable to log water intake.");
    } finally {
      setBusyWater(false);
    }
  };

  const transition = getPageTransition(reducedMotion);
  const displayName = user?.display_name || "Friend";

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!summary) {
    return (
      <Card className="space-y-3 py-8 text-center">
        <p className="text-sm text-danger">{error || "Dashboard unavailable."}</p>
        <div>
          <Button onClick={loadSummary}>Retry</Button>
        </div>
      </Card>
    );
  }

  const waterMl = summary.water_today_ml ?? 0;
  const waterGoal = summary.daily_water_goal_ml || 2000;
  const waterPct = Math.min(100, Math.round((waterMl / waterGoal) * 100));
  const totalTasksToday =
    summary.tasks_today.pending_count + summary.tasks_today.completed_today_count;
  const taskPct =
    totalTasksToday > 0
      ? (summary.tasks_today.completed_today_count / totalTasksToday) * 100
      : 0;
  const habitPct =
    summary.habits_today.total_count > 0
      ? (summary.habits_today.completed_count / summary.habits_today.total_count) * 100
      : 0;
  const overallPct = Math.round((taskPct + habitPct + waterPct) / 3);
  const topTasks = summary.tasks_today.items.slice(0, 3);

  return (
    <motion.div {...transition} className="space-y-6">
      {error && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* A. Welcome Section */}
      <Card className="relative overflow-hidden">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {formatDisplayDate()} · {summary.timezone}
            </p>
            <h1 className="font-display text-2xl font-semibold text-ink sm:text-[30px] sm:leading-tight">
              {getGreeting()}, {displayName}
            </h1>
            <p className="max-w-xl text-sm text-ink-secondary">
              {summary.tasks_today.pending_count} pending{" "}
              {summary.tasks_today.pending_count === 1 ? "task" : "tasks"} due today ·{" "}
              {summary.habits_today.completed_count}/{summary.habits_today.total_count}{" "}
              habits tended.
            </p>
          </div>

          <div className="w-full max-w-[260px] shrink-0 self-end md:self-center">
            <MeadowBannerSvg className="h-auto w-full" />
          </div>
        </div>
      </Card>

      {/* B. Daily Overview */}
      <section aria-label="Daily overview" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card padding="compact" interactive>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Habits Tended</span>
            <Sprout className="h-4 w-4 text-accent" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {summary.habits_today.completed_count} / {summary.habits_today.total_count}
          </p>
          <ProgressBar
            value={summary.habits_today.completed_count}
            max={Math.max(1, summary.habits_today.total_count)}
            height="sm"
            ariaLabel="Daily habits progress"
            className="mt-3"
          />
        </Card>

        <Card padding="compact" interactive>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Tasks Completed Today</span>
            <CheckCircle2 className="h-4 w-4 text-success" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {summary.tasks_today.completed_today_count}{" "}
            <span className="text-sm font-normal text-ink-muted">
              ({summary.tasks_today.pending_count} pending)
            </span>
          </p>
          <ProgressBar
            value={summary.tasks_today.completed_today_count}
            max={Math.max(1, totalTasksToday)}
            tone="success"
            height="sm"
            ariaLabel="Daily tasks progress"
            className="mt-3"
          />
        </Card>

        <Card padding="compact" interactive>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Water Intake</span>
            <Droplets className="h-4 w-4 text-water" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {waterMl}{" "}
            <span className="text-sm font-normal text-ink-muted">/ {waterGoal} ml</span>
          </p>
          <ProgressBar
            value={waterMl}
            max={waterGoal}
            tone="water"
            height="sm"
            ariaLabel="Daily water intake progress"
            className="mt-3"
          />
        </Card>

        <Card padding="compact" interactive>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Daily Rhythm</span>
            <Sparkles className="h-4 w-4 text-warning" strokeWidth={1.75} />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-ink">
            {overallPct}%
          </p>
          <ProgressBar
            value={overallPct}
            max={100}
            height="sm"
            ariaLabel="Overall daily progress"
            className="mt-3"
          />
        </Card>
      </section>

      {/* Main 12-Column Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* C. Top Three Tasks */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Today&apos;s Top Tasks
                </h2>
                <p className="text-xs text-ink-muted">
                  Due today, ordered by priority
                </p>
              </div>
              <Link
                to="/tasks"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
              >
                <span>Open Tasks</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <form onSubmit={handleQuickAddTask} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <input
                  id="dashboard-quick-add-input"
                  type="text"
                  aria-label="Quick-add task for today"
                  placeholder="Quick-add a task for today..."
                  value={quickTaskTitle}
                  onChange={(e) => {
                    setQuickTaskTitle(e.target.value);
                    if (quickAddError) setQuickAddError("");
                  }}
                  maxLength={200}
                  disabled={quickAddBusy}
                  className="w-full rounded-md border border-border-soft bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={quickAddBusy}
                  aria-label="Quick-add task"
                  className="shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>{quickAddBusy ? "Adding..." : "Add"}</span>
                </Button>
              </div>
              {quickAddError && (
                <p role="alert" className="text-xs text-danger">
                  {quickAddError}
                </p>
              )}
            </form>

            {topTasks.length === 0 ? (
              <div className="rounded-md bg-surface-muted/50 px-4 py-6 text-center text-sm text-ink-muted">
                No pending tasks due today.{" "}
                <Link to="/tasks" className="font-medium text-accent hover:underline">
                  Add a task
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {topTasks.map((task) => {
                  const badge = PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.medium;
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border-soft bg-surface px-3.5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Checkbox
                          checked={false}
                          onChange={() => handleCompleteTask(task)}
                          ariaLabel={`Complete "${task.title}"`}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">
                            {task.title}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {task.category || "General"}
                            {task.due_time ? ` · ${task.due_time.slice(0, 5)}` : ""}
                            {task.estimated_minutes != null
                              ? ` · ${formatEstimatedDuration(task.estimated_minutes)}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <Badge variant={badge.variant} className="shrink-0">
                        {badge.label}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* D. Today's Habits */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Today&apos;s Habits
                </h2>
                <p className="text-xs text-ink-muted">
                  Consistent, non-punitive daily rituals
                </p>
              </div>
              <Link
                to="/habits"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
              >
                <span>Habit Garden</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {summary.habits_today.items.length === 0 ? (
              <div className="rounded-md bg-surface-muted/50 px-4 py-6 text-center text-sm text-ink-muted">
                No active habits yet.{" "}
                <Link to="/habits" className="font-medium text-accent hover:underline">
                  Plant your first habit
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {summary.habits_today.items.map((habit) => (
                  <button
                    key={habit.id}
                    type="button"
                    disabled={busyHabitId === habit.id}
                    onClick={() => handleToggleHabit(habit)}
                    aria-pressed={habit.completed_on_date}
                    className={`flex items-center justify-between gap-3 rounded-md border p-3.5 text-left transition-all ${
                      habit.completed_on_date
                        ? "border-accent/40 bg-accent-secondary/45"
                        : "border-border-soft bg-surface-muted/40 hover:border-accent/40 hover:bg-surface-muted"
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium text-ink">
                        {habit.title}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {habit.frequency_type} · {habit.completed_count_on_date}/{habit.target_per_day}
                      </p>
                    </div>
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        habit.completed_on_date
                          ? "border-accent bg-accent text-white"
                          : "border-border-soft bg-surface text-ink-muted"
                      }`}
                    >
                      <Sprout className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>

          {/* I. Lazy-Loaded Weekly Consistency Chart */}
          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <LazyWeeklyConsistencyChart data={summary.weekly_consistency} />
          </Suspense>
        </div>

        {/* Right Column (4 cols) */}
        <div className="space-y-5 lg:col-span-4">
          {/* H. Garden Preview */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Growth Garden
                </h2>
                <p className="text-xs text-ink-muted">
                  Stage {summary.garden.tree_stage} · {summary.garden.stage_name}
                </p>
              </div>
              <Badge variant="sage">
                <Leaf className="h-3 w-3" />
                {summary.garden.total_points} GP
              </Badge>
            </div>

            <div className="flex flex-col items-center rounded-md bg-surface-muted/60 px-4 py-2 text-center">
              <GardenTreeSvg stage={summary.garden.tree_stage} size="sm" />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-ink-muted">
                <span>Next stage</span>
                <span>
                  {summary.garden.next_stage_points
                    ? `${summary.garden.total_points} / ${summary.garden.next_stage_points} GP`
                    : "Ancient Canopy"}
                </span>
              </div>
              <ProgressBar
                value={summary.garden.total_points}
                max={summary.garden.next_stage_points || Math.max(1, summary.garden.total_points)}
                height="sm"
                ariaLabel="Growth Garden stage progress"
              />
            </div>

            <Link to="/garden" className="block">
              <Button variant="secondary" className="w-full">
                <span>Visit Garden</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </Card>

          {/* E. Wellness Today (Water, Mood Check-in Status, Mindfulness) */}
          <WellnessSummaryCard
            summary={summary}
            busyWater={busyWater}
            waterStepMl={WATER_STEP_ML}
            onAddWater={handleAddWater}
          />

          {/* F. Budget Overview (Opt-in Privacy-First Widget) */}
          <BudgetOverviewWidget dateKey={summary.date || todayKey} />

          {/* F. Today's Schedule */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-accent" strokeWidth={1.75} />
                <h2 className="font-display text-lg font-semibold text-ink">
                  Today&apos;s Schedule
                </h2>
              </div>
              <Link
                to="/calendar"
                className="text-xs font-medium text-accent hover:text-accent-hover"
              >
                Calendar
              </Link>
            </div>

            {summary.events_today.length === 0 ? (
              <p className="rounded-md bg-surface-muted/50 px-3 py-4 text-center text-xs text-ink-muted">
                Clear skies today — enjoy the calm.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.events_today.map((event) => (
                  <div
                    key={event.id}
                    className="flex items-center justify-between gap-3 rounded-md bg-surface-muted/60 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {event.title}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {event.all_day
                          ? "All day"
                          : formatTimeInZone(event.start_at, summary.timezone, summary.time_format)}
                      </p>
                    </div>
                    <Badge variant="sage" className="shrink-0">
                      {event.category || event.color_tag}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* G. Reading Library Preview */}
          <ReadingPreviewCard
            summary={readingSummary}
            loading={readingLoading}
            error={readingError}
            onRetry={loadReadingSummary}
          />

          {/* H. Goals & Vision Preview */}
          <GoalsPreviewCard
            summary={goalsSummary}
            loading={goalsLoading}
            error={goalsError}
            onRetry={loadGoalsSummary}
          />
        </div>
      </div>
    </motion.div>
  );
}
