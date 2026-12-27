import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, CheckSquare, Plus, Search } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { Select } from "../../components/ui/Select";
import { Skeleton } from "../../components/ui/Skeleton";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { getPageTransition } from "../../lib/motion";
import { goalsApi } from "../goals/goalsApi";
import { TaskDetailDrawer } from "./TaskDetailDrawer";
import { TaskFormModal } from "./TaskFormModal";
import { TaskRow } from "./TaskRow";
import { tasksApi } from "./tasksApi";

const FILTER_TABS = [
  { key: "today", label: "Today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "all", label: "All" },
  { key: "completed", label: "Completed" },
];

export function TasksPage() {
  const { reducedMotion } = useTheme();
  const { notifyGardenAward } = useToast();
  const transition = getPageTransition(reducedMotion);

  const [activeFilter, setActiveFilter] = useState("all");
  const [priority, setPriority] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busyTaskId, setBusyTaskId] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [detailTask, setDetailTask] = useState(null);
  const [savingDetail, setSavingDetail] = useState(false);

  const [deletingTask, setDeletingTask] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [goals, setGoals] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("action") === "create") {
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let active = true;
    goalsApi
      .listGoals({ includeArchived: true, pageSize: 100 })
      .then((res) => {
        if (active) setGoals(res?.items || []);
      })
      .catch(() => {
        // Non-blocking: tasks continue to work even if goals fail to load
      });
    return () => {
      active = false;
    };
  }, []);

  const goalTitleMap = useMemo(
    () => Object.fromEntries(goals.map((g) => [g.id, g.title])),
    [goals]
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await tasksApi.listTasks({
        filter: activeFilter,
        priority,
        category: category.trim(),
        search: search.trim(),
      });
      setTasks(data);
    } catch (err) {
      setError(err.message || "Failed to load tasks.");
    } finally {
      setLoading(false);
    }
  }, [activeFilter, priority, category, search]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleCreateTask = async (payload) => {
    setCreating(true);
    try {
      await tasksApi.createTask(payload);
      setCreateOpen(false);
      setFeedback("Task created.");
      await loadTasks();
    } finally {
      setCreating(false);
    }
  };

  const handleToggleComplete = async (task) => {
    if (busyTaskId === task.id) return;
    setBusyTaskId(task.id);
    setError("");
    setFeedback("");
    const nextStatus = task.status === "done" ? "todo" : "done";
    try {
      const updated = await tasksApi.updateTask(task.id, { status: nextStatus });
      notifyGardenAward(updated.garden_award);
      setFeedback(
        nextStatus === "done"
          ? `"${task.title}" completed.`
          : `"${task.title}" reopened.`
      );
      await loadTasks();
    } catch (err) {
      setError(err.message || "Unable to update task status.");
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSaveDetail = async (taskId, payload) => {
    setSavingDetail(true);
    try {
      const updated = await tasksApi.updateTask(taskId, payload);
      notifyGardenAward(updated.garden_award);
      setDetailTask(updated);
      setFeedback("Task updated.");
      await loadTasks();
    } finally {
      setSavingDetail(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTask) return;
    setDeletingBusy(true);
    try {
      await tasksApi.deleteTask(deletingTask.id);
      if (detailTask?.id === deletingTask.id) {
        setDetailTask(null);
      }
      setDeletingTask(null);
      setFeedback("Task deleted.");
      await loadTasks();
    } catch (err) {
      setError(err.message || "Unable to delete task.");
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <motion.div {...transition} className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Tasks</h1>
          <p className="text-sm text-ink-secondary">
            Clear, unhurried task management with calm filtering.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>New Task</span>
        </Button>
      </div>

      {/* Filter Bar */}
      <Card padding="compact" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveFilter(tab.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                activeFilter === tab.key
                  ? "bg-accent text-white"
                  : "bg-surface-muted text-ink-secondary hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              aria-label="Search tasks"
              placeholder="Search title or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-border-soft bg-surface-muted py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          <Select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </Select>

          <input
            type="text"
            aria-label="Filter by category"
            placeholder="Filter by category..."
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-md border border-border-soft bg-surface-muted px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
          />
        </div>
      </Card>

      {error && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {feedback && (
        <div role="status" className="flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={
            activeFilter === "today"
              ? "All caught up for today"
              : "No tasks match this view"
          }
          description="Take a breath, or add a new task when you are ready."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Add Task</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              goalTitle={task.goal_id ? goalTitleMap[task.goal_id] || "" : ""}
              busy={busyTaskId === task.id}
              onToggleComplete={handleToggleComplete}
              onOpenDetail={(t) => setDetailTask(t)}
              onRequestDelete={(t) => setDeletingTask(t)}
            />
          ))}
        </div>
      )}

      <TaskFormModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateTask}
        goals={goals}
        submitting={creating}
      />

      <TaskDetailDrawer
        task={detailTask}
        isOpen={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        onSave={handleSaveDetail}
        onRequestDelete={(t) => setDeletingTask(t)}
        goals={goals}
        saving={savingDetail}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingTask)}
        onClose={() => setDeletingTask(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Task"
        message={`Are you sure you want to delete "${deletingTask?.title}"?`}
        loading={deletingBusy}
      />
    </motion.div>
  );
}
