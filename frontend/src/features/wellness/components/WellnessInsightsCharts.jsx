import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { MOOD_MAP, hasAnyWellnessData } from "../utils/wellnessHelpers";

function ChartTooltip({ active, payload, label, unit }) {
  if (!active || !payload?.length) return null;
  const val = payload[0].value;
  return (
    <div className="rounded-md border border-border-soft bg-surface px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-ink">{label}</p>
      <p className="text-ink-secondary">
        {val !== null && val !== undefined ? `${val} ${unit}` : "No entry"}
      </p>
    </div>
  );
}

function MoodTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  const meta = item.mood_level ? MOOD_MAP[item.mood_level] : null;
  return (
    <div className="rounded-md border border-border-soft bg-surface px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-ink">{label}</p>
      <p className="text-ink-secondary">{meta ? meta.label : "No entry"}</p>
    </div>
  );
}

export function WellnessInsightsCharts({ summary, days, onChangeDays }) {
  if (!hasAnyWellnessData(summary)) {
    return (
      <div className="space-y-4">
        <div className="flex justify-end gap-2">
          {[7, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onChangeDays(d)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                days === d
                  ? "bg-accent text-white"
                  : "border border-border-soft bg-surface text-ink-secondary"
              }`}
            >
              Last {d} Days
            </button>
          ))}
        </div>
        <EmptyState
          icon={BarChart3}
          title="No wellness trends yet"
          description="Log water intake, a mood reflection, or a breathing session to see your genuine history here."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Showing genuine recorded entries in {summary.timezone}
        </p>
        <div className="flex gap-2">
          {[7, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onChangeDays(d)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                days === d
                  ? "bg-accent text-white"
                  : "border border-border-soft bg-surface text-ink-secondary hover:text-ink"
              }`}
            >
              Last {d} Days
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="font-display text-base font-semibold text-ink">
            Water Intake History (ml)
          </h3>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.water_history} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--border-soft)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                <Tooltip content={<ChartTooltip unit="ml" />} />
                <Bar dataKey="total_ml" fill="var(--status-water)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-3">
          <h3 className="font-display text-base font-semibold text-ink">
            Mood Trend (1–5)
          </h3>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={summary.mood_trend} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="var(--border-soft)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                <Tooltip content={<MoodTooltip />} />
                <Line
                  type="monotone"
                  dataKey="mood_score"
                  stroke="var(--accent-primary)"
                  strokeWidth={2.5}
                  connectNulls={false}
                  dot={{ r: 4, fill: "var(--accent-primary)" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h3 className="font-display text-base font-semibold text-ink">
          Mindfulness Minutes
        </h3>
        <div className="h-52 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.mindfulness_history} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="var(--border-soft)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
              <Tooltip content={<ChartTooltip unit="min" />} />
              <Bar dataKey="minutes" fill="var(--accent-primary)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

export default WellnessInsightsCharts;
