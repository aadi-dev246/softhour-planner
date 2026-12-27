import { Badge } from "../../../components/ui/Badge";

export function ReadingHistory({ logs = [] }) {
  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
        Reading History ({logs.length})
      </h3>

      {logs.length === 0 ? (
        <p className="rounded-md bg-surface-muted/50 px-3 py-3 text-xs text-ink-muted">
          No reading progress updates logged yet.
        </p>
      ) : (
        <div className="space-y-2">
          {logs.map((entry) => {
            const delta = Number(entry.pages_read || 0);
            const deltaLabel = delta >= 0 ? `+${delta} pages` : `${delta} pages`;
            return (
              <div
                key={entry.id}
                className="flex items-start justify-between gap-2 rounded-md border border-border-soft bg-surface-muted/30 px-3 py-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium text-ink">
                    Page {entry.previous_page} → {entry.new_page}
                  </p>
                  <p className="text-ink-muted">{entry.log_date}</p>
                  {entry.note && (
                    <p className="text-ink-secondary">{entry.note}</p>
                  )}
                </div>
                <Badge variant={delta >= 0 ? "sage" : "warning"}>{deltaLabel}</Badge>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
