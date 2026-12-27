import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { getMonthGridDays } from "../../../lib/dateUtils";
import { MOOD_MAP } from "../utils/wellnessHelpers";

const MOOD_DOT_CLASS = {
  very_low: "bg-danger",
  low: "bg-warning",
  neutral: "bg-ink-muted",
  good: "bg-accent",
  excellent: "bg-success",
};

export function WellnessHistoryCalendar({
  year,
  month,
  weekStartDay = "monday",
  selectedDate,
  moodsByDate,
  onSelectDate,
  onShiftMonth,
}) {
  const cells = getMonthGridDays(year, month, weekStartDay);
  const headers =
    weekStartDay === "sunday"
      ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month, 1));

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-base font-semibold text-ink">
          Mood Calendar · {monthLabel}
        </h3>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onShiftMonth(-1)}
            aria-label="Previous mood month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onShiftMonth(1)}
            aria-label="Next mood month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-ink-muted">
        {headers.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell) return <div key={`e-${idx}`} className="h-10" />;
          const mood = moodsByDate[cell.dateKey];
          const isSelected = cell.dateKey === selectedDate;
          const moodMeta = mood ? MOOD_MAP[mood.mood_level] : null;

          return (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => onSelectDate(cell.dateKey)}
              title={moodMeta ? `${cell.dateKey}: ${moodMeta.label}` : cell.dateKey}
              className={`flex h-10 flex-col items-center justify-center gap-1 rounded-md border text-xs transition-colors ${
                isSelected
                  ? "border-accent bg-accent-secondary/60 font-semibold text-ink"
                  : "border-border-soft bg-surface hover:bg-surface-muted/60 text-ink-secondary"
              }`}
            >
              <span>{cell.day}</span>
              {mood && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    MOOD_DOT_CLASS[mood.mood_level] || "bg-accent"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
