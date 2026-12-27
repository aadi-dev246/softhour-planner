import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-md border border-border-soft bg-surface px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-ink">{label}</p>
      <p className="text-ink-secondary">
        Rhythm score: <span className="font-medium text-accent">{item.score}%</span>
      </p>
      <p className="text-ink-muted">
        {item.habits_completed} habits · {item.tasks_completed} tasks
      </p>
    </div>
  );
}

export function WeeklyConsistencyChart({ data = [] }) {
  const avgScore =
    data.length > 0
      ? Math.round(data.reduce((sum, d) => sum + (d.score || 0), 0) / data.length)
      : 0;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Weekly Consistency
          </h2>
          <p className="text-xs text-ink-muted">
            7-day rhythm across completed habits and tasks
          </p>
        </div>
        <Badge variant="sage">7-Day Avg · {avgScore}%</Badge>
      </div>

      <div className="h-56 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
            <defs>
              <linearGradient id="softhourRhythmFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent-primary)" stopOpacity={0.35} />
                <stop offset="95%" stopColor="var(--accent-primary)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="var(--border-soft)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="day"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--text-muted)", fontSize: 12 }}
            />
            <YAxis
              domain={[0, 100]}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--text-muted)", fontSize: 12 }}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="score"
              stroke="var(--accent-primary)"
              strokeWidth={2.5}
              fill="url(#softhourRhythmFill)"
              activeDot={{
                r: 5,
                fill: "var(--accent-primary)",
                stroke: "var(--bg-surface)",
                strokeWidth: 2,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export default WeeklyConsistencyChart;
