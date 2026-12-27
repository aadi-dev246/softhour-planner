import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Plus, Sprout } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { Skeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { getTodayInTimeZone } from "../../lib/dateUtils";
import { getPageTransition } from "../../lib/motion";
import { goalsApi } from "../goals/goalsApi";
import { HabitCard } from "./HabitCard";
import { HabitFormModal } from "./HabitFormModal";
import { habitsApi } from "./habitsApi";

export function HabitsPage() {
  const { user } = useAuth();
  const { reducedMotion } = useTheme();
  const { notifyGardenAward } = useToast();
  const transition = getPageTransition(reducedMotion);
  const userTimezone = user?.preferences?.timezone || "UTC";

  const [selectedDate, setSelectedDate] = useState(() =>
    getTodayInTimeZone(userTimezone)
  );
  const [showArchived, setShowArchived] = useState(false);
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyHabitId, setBusyHabitId] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("action") === "create") {
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [editingHabit, setEditingHabit] = useState(null);
  const [submittingForm, setSubmittingForm] = useState(false);

  const [deletingHabit, setDeletingHabit] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [goals, setGoals] = useState([]);

  useEffect(() => {
    let active = true;
    goalsApi
      .listGoals({ includeArchived: true, pageSize: 100 })
      .then((res) => {
        if (active) setGoals(res?.items || []);
      })
      .catch(() => {
        // Non-blocking: habits continue to work if goals fail to load
      });
    return () => {
      active = false;
    };
  }, []);

  const goalTitleMap = useMemo(
    () => Object.fromEntries(goals.map((g) => [g.id, g.title])),
    [goals]
  );

  const loadHabits = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await habitsApi.listHabits({
        date: selectedDate,
        includeArchived: showArchived,
      });
      setHabits(data);
    } catch (err) {
      setError(err.message || "Failed to load habits.");
    } finally {
      setLoading(false);
    }
  }, [selectedDate, showArchived]);

  useEffect(() => {
    loadHabits();
  }, [loadHabits]);

  const handleSaveHabit = async (payload) => {
    setSubmittingForm(true);
    try {
      if (editingHabit) {
        await habitsApi.updateHabit(editingHabit.id, payload);
      } else {
        await habitsApi.createHabit(payload);
      }
      setFormOpen(false);
      setEditingHabit(null);
      await loadHabits();
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleSetLog = async (habit, logPayload) => {
    setBusyHabitId(habit.id);
    setError("");
    try {
      const res = await habitsApi.setHabitLog(habit.id, {
        date: selectedDate,
        ...logPayload,
      });
      notifyGardenAward(res.garden_award);
      await loadHabits();
    } catch (err) {
      setError(err.message || "Unable to update habit log.");
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleArchiveToggle = async (habit) => {
    setBusyHabitId(habit.id);
    setError("");
    try {
      await habitsApi.updateHabit(habit.id, {
        is_archived: !habit.is_archived,
      });
      await loadHabits();
    } catch (err) {
      setError(err.message || "Unable to update archive status.");
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingHabit) return;
    setDeletingBusy(true);
    try {
      await habitsApi.deleteHabit(deletingHabit.id);
      setDeletingHabit(null);
      await loadHabits();
    } catch (err) {
      setError(err.message || "Unable to delete habit.");
    } finally {
      setDeletingBusy(false);
    }
  };

  const displayedHabits = useMemo(() => {
    return showArchived
      ? habits.filter((h) => h.is_archived)
      : habits.filter((h) => !h.is_archived);
  }, [habits, showArchived]);

  const summary = useMemo(() => {
    const active = habits.filter((h) => !h.is_archived);
    const tendedToday = active.filter((h) => h.completed_on_date).length;
    const totalTends = habits.reduce((acc, h) => acc + (h.total_completions || 0), 0);
    return {
      activeCount: active.length,
      tendedToday,
      totalTends,
    };
  }, [habits]);

  return (
    <motion.div {...transition} className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Habit Garden</h1>
          <p className="text-sm text-ink-secondary">
            Consistent, gentle rituals in your {userTimezone} timezone.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            aria-label="Select habit log date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="rounded-md border border-border-soft bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
          <Button
            variant={showArchived ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setShowArchived((prev) => !prev)}
          >
            {showArchived ? "Active Habits" : "View Archived"}
          </Button>
          <Button
            onClick={() => {
              setEditingHabit(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>New Habit</span>
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card padding="compact">
          <p className="text-xs font-medium text-ink-muted">Tended on {selectedDate}</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary.tendedToday} / {summary.activeCount}
          </p>
        </Card>
        <Card padding="compact">
          <p className="text-xs font-medium text-ink-muted">Active Habits</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary.activeCount}
          </p>
        </Card>
        <Card padding="compact">
          <p className="text-xs font-medium text-ink-muted">Lifetime Tends</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary.totalTends}
          </p>
        </Card>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="space-y-4">
              <Skeleton className="h-10 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-9 w-full" />
            </Card>
          ))}
        </div>
      ) : displayedHabits.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title={
            showArchived
              ? "No archived habits"
              : "Plant your first daily habit"
          }
          description={
            showArchived
              ? "Habits you archive will rest here safely without losing their history."
              : "Start small with one gentle daily or weekly ritual."
          }
          action={
            !showArchived && (
              <Button
                onClick={() => {
                  setEditingHabit(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span>Plant First Habit</span>
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {displayedHabits.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              goalTitle={habit.goal_id ? goalTitleMap[habit.goal_id] || "" : ""}
              busy={busyHabitId === habit.id}
              onSetLog={handleSetLog}
              onEdit={(h) => {
                setEditingHabit(h);
                setFormOpen(true);
              }}
              onArchiveToggle={handleArchiveToggle}
              onDelete={(h) => setDeletingHabit(h)}
            />
          ))}
        </div>
      )}

      <HabitFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingHabit(null);
        }}
        onSubmit={handleSaveHabit}
        initialHabit={editingHabit}
        goals={goals}
        submitting={submittingForm}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingHabit)}
        onClose={() => setDeletingHabit(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Habit"
        message={`Are you sure you want to permanently delete "${deletingHabit?.title}" and its logs?`}
        loading={deletingBusy}
      />
    </motion.div>
  );
}
