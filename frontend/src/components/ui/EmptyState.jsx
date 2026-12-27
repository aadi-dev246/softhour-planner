import { Sprout } from "lucide-react";
import { Card } from "./Card";

export function EmptyState({
  icon: Icon = Sprout,
  title,
  description,
  action,
  className = "",
}) {
  return (
    <Card
      className={`flex flex-col items-center justify-center py-10 text-center ${className}`}
    >
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent-secondary text-accent">
        <Icon className="h-6 w-6" strokeWidth={1.75} />
      </span>
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-sm text-ink-secondary">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}
