import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Moon } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatSleepDuration, hasSleepTrendData } from "../utils/sleepHelpers";

function SleepTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-md border border-border-soft bg-surface px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-ink">{label}</p>
      <p className="text-ink-secondary">
        {item.duration_minutes != null
          ? `${formatSleepDuration(item.duration_minutes)} (${item.duration_minutes} min)`
          : "No entry"}
      </p>
      {item.quality_rating != null && (
        <p className="text-ink-muted">Quality: {item.quality_rating}/5</p>
      )}
    </div>
  );
}

export function SleepTrendChart({ summary }) {
  const trend = summary?.trend || [];
  const hasData = hasSleepTrendData(trend);

  if (!hasData) {
    return (
      <EmptyState
        icon={Moon}
        title="No weekly sleep trend yet"
        description="Log your bedtime and wake-up time to see your genuine 7-day sleep duration pattern."
      />
    );
  }

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold text-ink">
            Weekly Sleep Duration (minutes)
          </h3>
          <p className="text-xs text-ink-muted">
            {summary.logged_nights} logged{" "}
            {summary.logged_nights === 1 ? "night" : "nights"}
            {summary.average_duration_minutes != null
              ? ` · Avg ${formatSleepDuration(summary.average_duration_minutes)}`
              : ""}
            {summary.average_quality_rating != null
              ? ` · Avg quality ${summary.average_quality_rating}/5`
              : ""}
          </p>
        </div>
      </div>

      <div
        role="img"
        aria-label="Weekly sleep duration bar chart in minutes"
        className="h-56 w-full min-w-0"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-soft)" />
            <XAxis
              dataKey="day"
              tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              unit="m"
            />
            <Tooltip content={<SleepTooltip />} />
            <Bar
              dataKey="duration_minutes"
              name="Sleep (minutes)"
              fill="var(--color-accent)"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export default SleepTrendChart;
