import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRightLeft,
  Calendar as CalendarIcon,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Skeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import {
  addCalendarDays,
  formatTimeInZone,
  getDateKeyInZone,
  getMonthGridDays,
  getMonthQueryBounds,
  getTodayInTimeZone,
  getWeekDays,
  getWeekQueryBounds,
} from "../../lib/dateUtils";
import { getPageTransition } from "../../lib/motion";
import { habitsApi } from "../habits/habitsApi";
import { EventModal } from "./EventModal";
import { MoveEventModal } from "./MoveEventModal";
import { RecurrenceScopeModal } from "./RecurrenceScopeModal";
import { WeekViewGrid } from "./WeekViewGrid";
import { calendarApi } from "./calendarApi";
import { buildSchedulingSuggestions } from "./calendarSuggestions";
import {
  applyOptimisticEventMove,
  buildMoveEventPayload,
  getEventInstanceKey,
  resolveRecurringEditTarget,
} from "./calendarHelpers";

const COLOR_DOT = {
  sage: "bg-accent",
  amber: "bg-warning",
  water: "bg-water",
  plum: "bg-accent-secondary",
};

const COLOR_BADGE = {
  sage: "sage",
  amber: "warning",
  water: "water",
  plum: "neutral",
};

export function CalendarPage() {
  const { user } = useAuth();
  const { reducedMotion } = useTheme();
  const transition = getPageTransition(reducedMotion);

  const userTimezone = user?.preferences?.timezone || "UTC";
  const weekStartDay = user?.preferences?.week_start_day || "monday";
  const timeFormat = user?.preferences?.time_format || "12h";
  const todayKey = useMemo(() => getTodayInTimeZone(userTimezone), [userTimezone]);

  const [viewMode, setViewMode] = useState("month");
  const [viewMonth, setViewMonth] = useState(() => {
    const [y, m] = todayKey.split("-").map(Number);
    return { year: y, month: m - 1 };
  });
  const [weekAnchorDateKey, setWeekAnchorDateKey] = useState(todayKey);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const [events, setEvents] = useState([]);
  const [dueTasks, setDueTasks] = useState([]);
  const [habits, setHabits] = useState([]);
  const [dismissedSuggestions, setDismissedSuggestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [prefillDraft, setPrefillDraft] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("action") === "create") {
      setEditingEvent(null);
      setPrefillDraft(null);
      setModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [editScope, setEditScope] = useState(null);
  const [editOccurrenceDate, setEditOccurrenceDate] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [scopePrompt, setScopePrompt] = useState(null);
  const [scopeLoading, setScopeLoading] = useState(false);
  const [scopeError, setScopeError] = useState("");

  const [deletingEvent, setDeletingEvent] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [movingEvent, setMovingEvent] = useState(null);
  const [moveBusy, setMoveBusy] = useState(false);
  const [draggingKey, setDraggingKey] = useState("");
  const [dragOverDateKey, setDragOverDateKey] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const dragJustEndedRef = useRef(false);
  const draggedEventRef = useRef(null);

  const loadMonth = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const bounds =
        viewMode === "week"
          ? getWeekQueryBounds(weekAnchorDateKey, weekStartDay)
          : getMonthQueryBounds(viewMonth.year, viewMonth.month);
      const data = await calendarApi.listEvents(bounds);
      setEvents(data.events || []);
      setDueTasks(data.due_tasks || []);
    } catch (err) {
      setError(err.message || "Failed to load calendar events.");
    } finally {
      setLoading(false);
    }
  }, [viewMode, weekAnchorDateKey, weekStartDay, viewMonth]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  useEffect(() => {
    let active = true;
    habitsApi
      .listHabits({ date: selectedDateKey })
      .then((data) => {
        if (active) setHabits(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setHabits([]);
      });
    return () => {
      active = false;
    };
  }, [selectedDateKey]);

  const gridCells = useMemo(
    () => getMonthGridDays(viewMonth.year, viewMonth.month, weekStartDay),
    [viewMonth, weekStartDay]
  );

  const weekDays = useMemo(
    () => getWeekDays(weekAnchorDateKey, weekStartDay),
    [weekAnchorDateKey, weekStartDay]
  );

  const weekdayHeaders =
    weekStartDay === "sunday"
      ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date(viewMonth.year, viewMonth.month, 1));

  const weekRangeLabel = useMemo(() => {
    if (weekDays.length < 7) return "";
    return `${weekDays[0].monthShort} ${weekDays[0].day} – ${weekDays[6].monthShort} ${weekDays[6].day}`;
  }, [weekDays]);

  const activeDateKeys = useMemo(() => {
    if (viewMode === "week") {
      return weekDays.map((d) => d.dateKey);
    }
    return gridCells.filter(Boolean).map((c) => c.dateKey);
  }, [viewMode, weekDays, gridCells]);

  const eventsByDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      const startKey = getDateKeyInZone(ev.start_at, userTimezone);
      const endKey = getDateKeyInZone(ev.end_at, userTimezone);
      for (const dateKey of activeDateKeys) {
        if (startKey <= dateKey && dateKey <= endKey) {
          if (!map[dateKey]) map[dateKey] = [];
          map[dateKey].push(ev);
        }
      }
    }
    return map;
  }, [events, activeDateKeys, userTimezone]);

  const dueTasksByDate = useMemo(() => {
    const map = {};
    for (const task of dueTasks) {
      if (!task.due_date) continue;
      if (!map[task.due_date]) map[task.due_date] = [];
      map[task.due_date].push(task);
    }
    return map;
  }, [dueTasks]);

  const selectedEvents = eventsByDate[selectedDateKey] || [];
  const selectedTasks = dueTasksByDate[selectedDateKey] || [];
  const suggestions = useMemo(
    () =>
      buildSchedulingSuggestions({
        dateKey: selectedDateKey,
        events,
        habits,
        userPreferences: user?.preferences,
        dismissedIds: dismissedSuggestions,
        userTimezone,
      }),
    [selectedDateKey, events, habits, user?.preferences, dismissedSuggestions, userTimezone]
  );

  const shiftPeriod = (delta) => {
    if (viewMode === "week") {
      const nextKey = addCalendarDays(weekAnchorDateKey, delta * 7);
      setWeekAnchorDateKey(nextKey);
      setSelectedDateKey(nextKey);
      const [y, m] = nextKey.split("-").map(Number);
      setViewMonth({ year: y, month: m - 1 });
      return;
    }
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const jumpToToday = () => {
    const [y, m] = todayKey.split("-").map(Number);
    setViewMonth({ year: y, month: m - 1 });
    setWeekAnchorDateKey(todayKey);
    setSelectedDateKey(todayKey);
  };

  const handleScheduleSuggestion = (suggestion) => {
    setEditingEvent(null);
    setEditScope(null);
    setEditOccurrenceDate(null);
    setPrefillDraft({
      title: suggestion.title,
      description: suggestion.reason,
      all_day: false,
      start_at: `${suggestion.dateKey}T${suggestion.startTime}:00`,
      end_at: `${suggestion.dateKey}T${suggestion.endTime}:00`,
      color_tag: suggestion.colorTag,
      category: suggestion.category,
    });
    setModalOpen(true);
  };

  const handleSaveEvent = async (payload) => {
    setSubmitting(true);
    try {
      if (editingEvent) {
        await calendarApi.updateEvent(editingEvent.id, payload);
      } else {
        await calendarApi.createEvent(payload);
      }
      setModalOpen(false);
      setEditingEvent(null);
      setPrefillDraft(null);
      setEditScope(null);
      setEditOccurrenceDate(null);
      await loadMonth();
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = async (ev) => {
    if (!ev.is_recurring) {
      setEditingEvent(ev);
      setEditScope(null);
      setEditOccurrenceDate(null);
      setModalOpen(true);
      return;
    }

    setScopeError("");
    setScopeLoading(true);
    setScopePrompt({
      mode: "edit",
      occurrence: ev,
      master: null,
    });
    try {
      const master = await calendarApi.getMasterEvent(ev.id);
      setScopePrompt((prev) => (prev ? { ...prev, master } : null));
    } catch (err) {
      setScopeError(err.message || "Unable to load recurring series details.");
    } finally {
      setScopeLoading(false);
    }
  };

  const handleOpenDelete = (ev) => {
    if (!ev.is_recurring) {
      setDeletingEvent(ev);
      return;
    }
    setScopeError("");
    setScopeLoading(false);
    setScopePrompt({
      mode: "delete",
      occurrence: ev,
      master: null,
    });
  };

  const handleSelectScope = async (scope) => {
    if (!scopePrompt) return;
    const { mode, occurrence, master, targetDateKey } = scopePrompt;

    if (mode === "edit") {
      if (scope === "all_events" && !master) {
        setScopeError("Master series details are still loading or unavailable.");
        return;
      }
      const target = resolveRecurringEditTarget({
        expandedOccurrence: occurrence,
        masterEvent: master,
        scope,
      });
      setScopePrompt(null);
      setEditingEvent(target.initialEvent);
      setEditScope(target.editScope);
      setEditOccurrenceDate(target.occurrenceDate);
      setModalOpen(true);
      return;
    }

    if (mode === "move") {
      if (scope === "all_events" && !master) {
        setScopeError("Master series details are still loading or unavailable.");
        return;
      }
      const movePlan = buildMoveEventPayload({
        event: occurrence,
        masterEvent: master,
        targetDateKey,
        scope,
        userTimezone,
      });
      if (movePlan.error) {
        setScopeError(movePlan.error);
        return;
      }
      if (movePlan.isNoop) {
        setScopePrompt(null);
        return;
      }
      setScopeLoading(true);
      setScopeError("");
      try {
        await calendarApi.updateEvent(occurrence.id, movePlan.payload);
        setScopePrompt(null);
        setMovingEvent(null);
        await loadMonth();
        setLiveAnnouncement(`Moved "${occurrence.title}" to ${targetDateKey}.`);
      } catch (err) {
        const msg = err.message || "Unable to move recurring event.";
        setScopeError(msg);
        setLiveAnnouncement(msg);
      } finally {
        setScopeLoading(false);
      }
      return;
    }

    setScopeLoading(true);
    setScopeError("");
    try {
      await calendarApi.deleteEvent(occurrence.id, {
        scope,
        occurrenceDate: scope === "this_occurrence" ? occurrence.occurrence_date : undefined,
      });
      setScopePrompt(null);
      await loadMonth();
    } catch (err) {
      setScopeError(err.message || "Unable to delete recurring event.");
    } finally {
      setScopeLoading(false);
    }
  };

  const initiateMove = useCallback(
    async (ev, targetDateKey) => {
      if (!ev || !targetDateKey || moveBusy) return;
      setError("");

      if (ev.is_recurring) {
        const sourceDateKey = getDateKeyInZone(ev.start_at, userTimezone);
        if (sourceDateKey === targetDateKey) {
          setMovingEvent(null);
          return;
        }
        setMovingEvent(null);
        setScopeError("");
        setScopeLoading(true);
        setScopePrompt({
          mode: "move",
          occurrence: ev,
          master: null,
          targetDateKey,
        });
        try {
          const master = await calendarApi.getMasterEvent(ev.id);
          setScopePrompt((prev) => (prev ? { ...prev, master } : null));
        } catch (err) {
          setScopeError(err.message || "Unable to load recurring series details.");
        } finally {
          setScopeLoading(false);
        }
        return;
      }

      const movePlan = buildMoveEventPayload({
        event: ev,
        targetDateKey,
        userTimezone,
      });
      if (movePlan.error) {
        setError(movePlan.error);
        setLiveAnnouncement(movePlan.error);
        return;
      }
      if (movePlan.isNoop) {
        setMovingEvent(null);
        return;
      }

      const previousEvents = events;
      setMoveBusy(true);
      setMovingEvent(null);
      setEvents((prev) =>
        applyOptimisticEventMove(prev, { event: ev, targetDateKey, userTimezone })
      );

      try {
        await calendarApi.updateEvent(ev.id, movePlan.payload);
        await loadMonth();
        setLiveAnnouncement(`Moved "${ev.title}" to ${targetDateKey}.`);
      } catch (err) {
        setEvents(previousEvents);
        const msg = err.message || "Unable to move calendar event.";
        setError(msg);
        setLiveAnnouncement(msg);
      } finally {
        setMoveBusy(false);
      }
    },
    [events, loadMonth, moveBusy, userTimezone]
  );

  const handleConfirmDelete = async () => {
    if (!deletingEvent) return;
    setDeletingBusy(true);
    try {
      await calendarApi.deleteEvent(deletingEvent.id);
      setDeletingEvent(null);
      await loadMonth();
    } catch (err) {
      setError(err.message || "Unable to delete event.");
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <motion.div {...transition} className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Calendar</h1>
          <p className="text-sm text-ink-secondary">
            Monthly rhythm in {userTimezone} ({timeFormat}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Calendar view mode"
            className="inline-flex rounded-md border border-border-soft bg-surface p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("month")}
              aria-pressed={viewMode === "month"}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === "month"
                  ? "bg-accent text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekAnchorDateKey(selectedDateKey || todayKey);
                setViewMode("week");
              }}
              aria-pressed={viewMode === "week"}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === "week"
                  ? "bg-accent text-white"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              Week
            </button>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => shiftPeriod(-1)}
            aria-label={viewMode === "week" ? "Previous week" : "Previous month"}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="secondary" size="sm" onClick={jumpToToday}>
            Today
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => shiftPeriod(1)}
            aria-label={viewMode === "week" ? "Next week" : "Next month"}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            onClick={() => {
              setEditingEvent(null);
              setPrefillDraft(null);
              setEditScope(null);
              setEditOccurrenceDate(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>New Event</span>
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Month or Week Grid */}
        <Card className="lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-ink">
              {viewMode === "week" ? weekRangeLabel : monthLabel}
            </h2>
          </div>

          {viewMode === "month" && (
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-ink-muted">
              {weekdayHeaders.map((day) => (
                <div key={day} className="py-2">
                  {day}
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-7 gap-1.5 pt-2">
              {Array.from({ length: viewMode === "week" ? 7 : 35 }).map((_, i) => (
                <Skeleton key={i} className={viewMode === "week" ? "h-44 w-full" : "h-16 w-full"} />
              ))}
            </div>
          ) : viewMode === "week" ? (
            <WeekViewGrid
              weekDays={weekDays}
              eventsByDate={eventsByDate}
              dueTasksByDate={dueTasksByDate}
              todayKey={todayKey}
              selectedDateKey={selectedDateKey}
              dragOverDateKey={dragOverDateKey}
              draggingKey={draggingKey}
              moveBusy={moveBusy}
              userTimezone={userTimezone}
              timeFormat={timeFormat}
              draggedEventRef={draggedEventRef}
              dragJustEndedRef={dragJustEndedRef}
              onSelectDate={setSelectedDateKey}
              onOpenEvent={handleOpenEdit}
              onSetDraggingKey={setDraggingKey}
              onSetDragOverDateKey={setDragOverDateKey}
              onInitiateMove={initiateMove}
            />
          ) : (
            <div className="grid grid-cols-7 gap-1.5 pt-1">
              {gridCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="min-h-[68px]" />;
                }
                const dayEvents = eventsByDate[cell.dateKey] || [];
                const dayTasks = dueTasksByDate[cell.dateKey] || [];
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDateKey;
                const isDropTarget = dragOverDateKey === cell.dateKey;

                return (
                  <div
                    key={cell.dateKey}
                    role="gridcell"
                    aria-selected={isSelected}
                    onDragOver={(e) => {
                      if (moveBusy || !draggedEventRef.current) return;
                      e.preventDefault();
                      if (e.dataTransfer) {
                        e.dataTransfer.dropEffect = "move";
                      }
                      if (dragOverDateKey !== cell.dateKey) {
                        setDragOverDateKey(cell.dateKey);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                        setDragOverDateKey((prev) => (prev === cell.dateKey ? "" : prev));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverDateKey("");
                      setDraggingKey("");
                      const dropped = draggedEventRef.current;
                      draggedEventRef.current = null;
                      if (dropped) {
                        initiateMove(dropped, cell.dateKey);
                      }
                    }}
                    className={`flex min-h-[78px] flex-col items-start justify-between rounded-md border p-1.5 text-left transition-colors sm:p-2 ${
                      isDropTarget
                        ? "border-accent bg-accent-secondary/60 ring-2 ring-accent/60"
                        : isSelected
                          ? "border-accent bg-accent-secondary/50"
                          : isToday
                            ? "border-accent/50 bg-surface-muted/70"
                            : "border-border-soft bg-surface hover:bg-surface-muted/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDateKey(cell.dateKey)}
                      aria-label={`Select ${cell.dateKey}`}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                        isToday ? "bg-accent text-white" : "text-ink hover:bg-surface-muted"
                      }`}
                    >
                      {cell.day}
                    </button>

                    <div className="flex w-full flex-col gap-0.5 pt-1">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const instKey = getEventInstanceKey(ev);
                        const isDragging = draggingKey === instKey;
                        return (
                          <div
                            key={instKey}
                            draggable={!moveBusy}
                            onDragStart={(e) => {
                              draggedEventRef.current = ev;
                              setDraggingKey(instKey);
                              if (e.dataTransfer) {
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", instKey);
                              }
                            }}
                            onDragEnd={() => {
                              setDraggingKey("");
                              setDragOverDateKey("");
                              draggedEventRef.current = null;
                              dragJustEndedRef.current = true;
                              setTimeout(() => {
                                dragJustEndedRef.current = false;
                              }, 0);
                            }}
                            onClick={() => {
                              if (dragJustEndedRef.current) return;
                              setSelectedDateKey(cell.dateKey);
                            }}
                            title={ev.title}
                            className={`flex cursor-grab items-center gap-1 rounded px-1 py-0.5 text-[10px] leading-tight text-ink transition-opacity active:cursor-grabbing ${
                              isDragging
                                ? "opacity-50"
                                : "bg-surface-muted/80 hover:bg-surface-muted"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                COLOR_DOT[ev.color_tag] || COLOR_DOT.sage
                              }`}
                            />
                            <span className="hidden truncate sm:inline">{ev.title}</span>
                          </div>
                        );
                      })}
                      {dayEvents.length > 2 && (
                        <span className="text-[10px] font-medium text-ink-muted">
                          +{dayEvents.length - 2} more
                        </span>
                      )}
                      {dayTasks.length > 0 && (
                        <span
                          title={`${dayTasks.length} due task(s)`}
                          className="text-[10px] font-medium text-ink-muted"
                        >
                          +{dayTasks.length}t
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Selected Day Agenda */}
        <Card className="space-y-4 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-border-soft pb-3">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-accent" strokeWidth={1.75} />
              <h2 className="font-display text-lg font-semibold text-ink">
                {selectedDateKey}
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingEvent(null);
                setEditScope(null);
                setEditOccurrenceDate(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Events ({selectedEvents.length})
            </h3>
            {selectedEvents.length === 0 ? (
              <p className="rounded-md bg-surface-muted/50 px-3 py-4 text-center text-xs text-ink-muted">
                Clear skies — no events scheduled.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedEvents.map((ev) => (
                  <div
                    key={`${ev.id}-${ev.occurrence_date || ev.start_at}`}
                    className="rounded-md border border-border-soft bg-surface-muted/40 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                          <span className="truncate">{ev.title}</span>
                          {ev.is_recurring && (
                            <Repeat
                              className="h-3.5 w-3.5 shrink-0 text-accent"
                              aria-label="Recurring event"
                            />
                          )}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {ev.all_day
                            ? "All day"
                            : `${formatTimeInZone(ev.start_at, userTimezone, timeFormat)} – ${formatTimeInZone(ev.end_at, userTimezone, timeFormat)}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setMovingEvent(ev)}
                          disabled={moveBusy}
                          aria-label={`Move ${ev.title} to date`}
                          title="Move to date"
                          className="rounded-sm p-1 text-ink-muted hover:text-accent disabled:opacity-50"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(ev)}
                          aria-label={`Edit ${ev.title}`}
                          className="rounded-sm p-1 text-ink-muted hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDelete(ev)}
                          aria-label={`Delete ${ev.title}`}
                          className="rounded-sm p-1 text-ink-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {(ev.category || ev.color_tag) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge variant={COLOR_BADGE[ev.color_tag] || "sage"}>
                          {ev.category || ev.color_tag}
                        </Badge>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-t border-border-soft pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Due Tasks ({selectedTasks.length})
            </h3>
            {selectedTasks.length === 0 ? (
              <p className="text-xs text-ink-muted">No tasks due on this date.</p>
            ) : (
              <div className="space-y-2">
                {selectedTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-md bg-surface-muted/60 px-3 py-2 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <CheckSquare className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span
                        className={`truncate font-medium ${
                          task.status === "done"
                            ? "text-ink-muted line-through"
                            : "text-ink"
                        }`}
                      >
                        {task.title}
                      </span>
                    </span>
                    <Badge variant="neutral">{task.priority}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gentle Habit & Wellness Suggestions */}
          <div className="space-y-2.5 border-t border-border-soft pt-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <span>Gentle Suggestions</span>
              </h3>
              <span className="text-[11px] text-ink-muted">Optional</span>
            </div>

            {suggestions.length === 0 ? (
              <p className="rounded-md bg-surface-muted/40 px-3 py-2.5 text-xs text-ink-muted">
                No suggestions right now for {selectedDateKey}.
              </p>
            ) : (
              <div className="space-y-2">
                {suggestions.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-md border border-dashed border-border-soft bg-surface-muted/35 p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={item.kind === "habit" ? "sage" : "water"}>
                            Suggestion · {item.kind === "habit" ? "Habit" : "Wellness"}
                          </Badge>
                          <span className="text-[11px] text-ink-muted">
                            {item.startTime}–{item.endTime}
                          </span>
                        </div>
                        <p className="font-medium text-ink">{item.title}</p>
                        <p className="text-[11px] text-ink-muted">{item.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDismissedSuggestions((prev) => [...prev, item.id])
                        }
                        aria-label={`Dismiss ${item.title} suggestion`}
                        className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 flex justify-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleScheduleSuggestion(item)}
                      >
                        Schedule
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <EventModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
          setPrefillDraft(null);
          setEditScope(null);
          setEditOccurrenceDate(null);
        }}
        onSubmit={handleSaveEvent}
        initialEvent={editingEvent}
        prefillDraft={prefillDraft}
        editScope={editScope}
        occurrenceDate={editOccurrenceDate}
        defaultDateKey={selectedDateKey}
        userTimezone={userTimezone}
        submitting={submitting}
      />

      <RecurrenceScopeModal
        isOpen={Boolean(scopePrompt)}
        mode={scopePrompt?.mode || "edit"}
        eventTitle={scopePrompt?.occurrence?.title || ""}
        occurrenceDate={scopePrompt?.occurrence?.occurrence_date || ""}
        targetDate={scopePrompt?.targetDateKey || ""}
        loading={scopeLoading}
        error={scopeError}
        onSelectScope={handleSelectScope}
        onClose={() => {
          if (!scopeLoading) {
            setScopePrompt(null);
            setScopeError("");
          }
        }}
      />

      <MoveEventModal
        isOpen={Boolean(movingEvent)}
        event={movingEvent}
        userTimezone={userTimezone}
        busy={moveBusy}
        onConfirm={(targetDate) => initiateMove(movingEvent, targetDate)}
        onClose={() => {
          if (!moveBusy) setMovingEvent(null);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingEvent)}
        onClose={() => setDeletingEvent(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Event"
        message={`Are you sure you want to delete "${deletingEvent?.title}"?`}
        loading={deletingBusy}
      />
    </motion.div>
  );
}
