import { Link } from "react-router-dom";
import { ArrowRight, Droplets, Plus, Smile, Wind } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { getWellnessCardState } from "../dashboardHelpers";

export function WellnessSummaryCard({
  summary,
  busyWater = false,
  waterStepMl = 250,
  onAddWater,
}) {
  const {
    waterMl,
    waterGoal,
    waterPct,
    remainingMl,
    hasMoodCheckin,
    moodStatusLabel,
    mindfulnessMinutes,
    breathingSessions,
  } = getWellnessCardState(summary);

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-water/15 text-water">
            <Droplets className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Wellness Today
            </h2>
            <p className="text-xs text-ink-muted">Goal: {waterGoal} ml</p>
          </div>
        </div>
        <Badge variant="water">{waterPct}%</Badge>
      </div>

      {/* Water Intake */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-2xl font-semibold text-ink">
            {waterMl} ml
          </span>
          <span className="text-xs text-ink-muted">
            {remainingMl} ml remaining
          </span>
        </div>
        <ProgressBar
          value={waterMl}
          max={waterGoal}
          tone="water"
          ariaLabel="Water intake progress"
        />
      </div>

      {/* Mood Check-In & Mindfulness Status (Privacy-Safe) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-md border border-border-soft bg-surface-muted/45 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
            <Smile className="h-3.5 w-3.5 text-accent" />
            <span>Mood Check-in</span>
          </div>
          <div className="mt-1.5">
            <Badge variant={hasMoodCheckin ? "success" : "neutral"}>
              {moodStatusLabel}
            </Badge>
          </div>
        </div>

        <div className="rounded-md border border-border-soft bg-surface-muted/45 p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
            <Wind className="h-3.5 w-3.5 text-water" />
            <span>Mindfulness</span>
          </div>
          <p className="mt-1 text-sm font-semibold text-ink">
            {mindfulnessMinutes} min
          </p>
          <p className="text-[11px] text-ink-muted">
            {breathingSessions} {breathingSessions === 1 ? "session" : "sessions"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          disabled={busyWater}
          onClick={onAddWater}
          className="flex-1"
        >
          <Plus className="h-4 w-4" />
          <span>{busyWater ? "Saving..." : `Add ${waterStepMl} ml`}</span>
        </Button>
        <Link
          to="/wellness"
          className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-accent hover:bg-surface-muted"
        >
          <span>Open Wellness</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </Card>
  );
}
