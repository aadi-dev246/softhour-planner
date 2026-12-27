import { BookMarked, BookOpen, CheckCircle2, FileText } from "lucide-react";
import { Card } from "../../../components/ui/Card";

export function ReadingSummaryCards({ counts, pagesThisMonth = null }) {
  const cards = [
    {
      label: "Currently Reading",
      value: counts?.currently_reading ?? 0,
      icon: BookOpen,
      tone: "text-accent",
    },
    {
      label: "Completed",
      value: counts?.completed ?? 0,
      icon: CheckCircle2,
      tone: "text-success",
    },
    {
      label: "Want to Read",
      value: counts?.want_to_read ?? 0,
      icon: BookMarked,
      tone: "text-ink-secondary",
    },
    {
      label: "Pages This Month",
      value: pagesThisMonth ?? 0,
      icon: FileText,
      tone: "text-water",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-xs font-medium text-ink-muted">{item.label}</p>
              <p className="mt-1 font-display text-2xl font-semibold text-ink">
                {item.value}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-muted">
              <Icon className={`h-5 w-5 ${item.tone}`} strokeWidth={1.75} />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
