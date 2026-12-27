import { CheckSquare, Repeat } from "lucide-react";
import { formatTimeInZone } from "../../lib/dateUtils";
import { getEventInstanceKey } from "./calendarHelpers";

const COLOR_DOT = {
  sage: "bg-accent",
  amber: "bg-warning",
  water: "bg-water",
  plum: "bg-accent-secondary",
};

export function WeekViewGrid({
  weekDays,
  eventsByDate,
  dueTasksByDate,
  todayKey,
  selectedDateKey,
  dragOverDateKey,
  draggingKey,
  moveBusy,
  userTimezone,
  timeFormat,
  draggedEventRef,
  dragJustEndedRef,
  onSelectDate,
  onOpenEvent,
  onSetDraggingKey,
  onSetDragOverDateKey,
  onInitiateMove,
}) {
  return (
    <div
      role="grid"
      aria-label="Weekly calendar"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7"
    >
      {weekDays.map((dayObj) => {
        const dayEvents = eventsByDate[dayObj.dateKey] || [];
        const allDayEvents = dayEvents.filter((ev) => ev.all_day);
        const timedEvents = dayEvents
          .filter((ev) => !ev.all_day)
          .sort((a, b) => new Date(a.start_at) - new Date(b.start_at));
        const dayTasks = dueTasksByDate[dayObj.dateKey] || [];

        const isToday = dayObj.dateKey === todayKey;
        const isSelected = dayObj.dateKey === selectedDateKey;
        const isDropTarget = dragOverDateKey === dayObj.dateKey;

        return (
          <div
            key={dayObj.dateKey}
            role="gridcell"
            aria-selected={isSelected}
            onDragOver={(e) => {
              if (moveBusy || !draggedEventRef.current) return;
              e.preventDefault();
              if (e.dataTransfer) {
                e.dataTransfer.dropEffect = "move";
              }
              if (dragOverDateKey !== dayObj.dateKey) {
                onSetDragOverDateKey(dayObj.dateKey);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) {
                onSetDragOverDateKey((prev) => (prev === dayObj.dateKey ? "" : prev));
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              onSetDragOverDateKey("");
              onSetDraggingKey("");
              const dropped = draggedEventRef.current;
              draggedEventRef.current = null;
              if (dropped) {
                onInitiateMove(dropped, dayObj.dateKey);
              }
            }}
            className={`flex min-h-[220px] flex-col rounded-md border p-2.5 transition-colors ${
              isDropTarget
                ? "border-accent bg-accent-secondary/60 ring-2 ring-accent/60"
                : isSelected
                  ? "border-accent bg-accent-secondary/35"
                  : isToday
                    ? "border-accent/50 bg-surface-muted/70"
                    : "border-border-soft bg-surface"
            }`}
          >
            {/* Day Header */}
            <button
              type="button"
              onClick={() => onSelectDate(dayObj.dateKey)}
              aria-label={`Select ${dayObj.dateKey}`}
              className="mb-2 flex items-center justify-between border-b border-border-soft/70 pb-2 text-left"
            >
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                  {dayObj.weekdayShort}
                </p>
                <p className="text-xs font-medium text-ink-secondary">
                  {dayObj.monthShort}
                </p>
              </div>
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                  isToday ? "bg-accent text-white" : "bg-surface-muted text-ink"
                }`}
              >
                {dayObj.day}
              </span>
            </button>

            {/* All-day Events */}
            {allDayEvents.length > 0 && (
              <div className="mb-2 space-y-1">
                {allDayEvents.map((ev) => {
                  const instKey = getEventInstanceKey(ev);
                  const isDragging = draggingKey === instKey;
                  return (
                    <button
                      key={instKey}
                      type="button"
                      draggable={!moveBusy}
                      onDragStart={(e) => {
                        draggedEventRef.current = ev;
                        onSetDraggingKey(instKey);
                        if (e.dataTransfer) {
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", instKey);
                        }
                      }}
                      onDragEnd={() => {
                        onSetDraggingKey("");
                        onSetDragOverDateKey("");
                        draggedEventRef.current = null;
                        dragJustEndedRef.current = true;
                        setTimeout(() => {
                          dragJustEndedRef.current = false;
                        }, 0);
                      }}
                      onClick={() => {
                        if (dragJustEndedRef.current) return;
                        onSelectDate(dayObj.dateKey);
                        onOpenEvent(ev);
                      }}
                      className={`flex w-full items-center gap-1.5 rounded bg-accent-secondary/70 px-2 py-1 text-left text-[11px] font-medium text-ink transition-opacity ${
                        isDragging ? "opacity-50" : "hover:bg-accent-secondary"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          COLOR_DOT[ev.color_tag] || COLOR_DOT.sage
                        }`}
                      />
                      <span className="truncate">{ev.title}</span>
                      <span className="ml-auto shrink-0 text-[9px] uppercase text-ink-muted">
                        All day
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Timed Events */}
            <div className="flex-1 space-y-1.5">
              {timedEvents.map((ev) => {
                const instKey = getEventInstanceKey(ev);
                const isDragging = draggingKey === instKey;
                return (
                  <button
                    key={instKey}
                    type="button"
                    draggable={!moveBusy}
                    onDragStart={(e) => {
                      draggedEventRef.current = ev;
                      onSetDraggingKey(instKey);
                      if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", instKey);
                      }
                    }}
                    onDragEnd={() => {
                      onSetDraggingKey("");
                      onSetDragOverDateKey("");
                      draggedEventRef.current = null;
                      dragJustEndedRef.current = true;
                      setTimeout(() => {
                        dragJustEndedRef.current = false;
                      }, 0);
                    }}
                    onClick={() => {
                      if (dragJustEndedRef.current) return;
                      onSelectDate(dayObj.dateKey);
                      onOpenEvent(ev);
                    }}
                    className={`flex w-full flex-col gap-0.5 rounded border border-border-soft bg-surface-muted/60 px-2 py-1.5 text-left transition-opacity ${
                      isDragging ? "opacity-50" : "hover:bg-surface-muted"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          COLOR_DOT[ev.color_tag] || COLOR_DOT.sage
                        }`}
                      />
                      <span className="truncate text-xs font-medium text-ink">
                        {ev.title}
                      </span>
                      {ev.is_recurring && (
                        <Repeat className="ml-auto h-3 w-3 shrink-0 text-accent" />
                      )}
                    </div>
                    <span className="text-[10px] text-ink-muted">
                      {formatTimeInZone(ev.start_at, userTimezone, timeFormat)}
                    </span>
                  </button>
                );
              })}

              {allDayEvents.length === 0 && timedEvents.length === 0 && dayTasks.length === 0 && (
                <p className="pt-4 text-center text-[11px] text-ink-muted">
                  Open day
                </p>
              )}
            </div>

            {/* Due Tasks */}
            {dayTasks.length > 0 && (
              <div className="mt-2 space-y-1 border-t border-border-soft/60 pt-1.5">
                {dayTasks.slice(0, 2).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-1 text-[10px] text-ink-secondary"
                  >
                    <CheckSquare className="h-3 w-3 shrink-0 text-accent" />
                    <span className="truncate">{t.title}</span>
                  </div>
                ))}
                {dayTasks.length > 2 && (
                  <span className="block text-[10px] text-ink-muted">
                    +{dayTasks.length - 2} more tasks
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
