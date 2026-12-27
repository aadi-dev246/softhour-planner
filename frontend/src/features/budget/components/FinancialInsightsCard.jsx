import { Sparkles } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { buildAnalyticsInsights } from "../utils/budgetHelpers";

export function FinancialInsightsCard({ summary, analytics = null }) {
  const insights = buildAnalyticsInsights(summary, analytics);

  return (
    <Card>
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent-secondary text-accent">
          <Sparkles className="h-4 w-4" strokeWidth={1.85} />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Monthly Insights
          </h2>
          <p className="text-xs text-ink-secondary">
            Calm summary derived directly from your recorded entries
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-2.5">
        {insights.map((line, index) => (
          <li
            key={index}
            className="rounded-md border border-border-soft bg-surface-muted/35 px-3.5 py-2.5 text-sm leading-relaxed text-ink-secondary"
          >
            {line}
          </li>
        ))}
      </ul>
    </Card>
  );
}
