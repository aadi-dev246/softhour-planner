import { Link } from "react-router-dom";
import { ArrowRight, BookOpen } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Skeleton } from "../../../components/ui/Skeleton";
import {
  formatProgressLabel,
  sanitizeDashboardReadingSummary,
} from "../../reading/readingHelpers";

export function ReadingPreviewCard({
  summary = null,
  loading = false,
  error = "",
  onRetry,
}) {
  const safeSummary = sanitizeDashboardReadingSummary(summary);
  const activeBooks = safeSummary?.currently_reading || [];

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-accent" strokeWidth={1.75} />
          <h2 className="font-display text-lg font-semibold text-ink">
            Reading Library
          </h2>
        </div>
        {safeSummary && (
          <Badge variant="sage">
            {safeSummary.completed_count} completed
          </Badge>
        )}
      </div>

      {loading && !safeSummary ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          <span>{error}</span>
          {onRetry && (
            <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      ) : activeBooks.length === 0 ? (
        <p className="text-xs text-ink-secondary">
          {safeSummary && safeSummary.want_to_read_count > 0
            ? `${safeSummary.want_to_read_count} book(s) waiting on your shelf. Start reading whenever you're ready.`
            : "No books currently in progress. Add a book to track your reading gently."}
        </p>
      ) : (
        <div className="space-y-2.5">
          {activeBooks.map((book) => {
            const hasTotal = book.total_pages != null && book.total_pages > 0;
            return (
              <div
                key={book.id}
                className="space-y-1.5 rounded-md border border-border-soft bg-surface-muted/40 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{book.title}</p>
                    {book.author && (
                      <p className="truncate text-xs text-ink-muted">{book.author}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-ink-secondary">
                    {formatProgressLabel(book.current_page, book.total_pages, book.progress_pct)}
                  </span>
                </div>
                {hasTotal && (
                  <ProgressBar
                    value={book.current_page}
                    max={book.total_pages}
                    tone="accent"
                    height="sm"
                    ariaLabel={`${book.title} reading progress`}
                  />
                )}
              </div>
            );
          })}
          <p className="text-[11px] text-ink-muted">
            {safeSummary.currently_reading_count} currently reading ·{" "}
            {safeSummary.pages_read_this_month} pages this month
          </p>
        </div>
      )}

      <Link
        to="/reading"
        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover"
      >
        <span>Open Reading Library</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </Card>
  );
}
