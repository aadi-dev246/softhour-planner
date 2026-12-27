import { Pencil, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Drawer } from "../../../components/ui/Drawer";
import { Select } from "../../../components/ui/Select";
import { Skeleton } from "../../../components/ui/Skeleton";
import { BOOK_STATUS_META, BOOK_STATUS_OPTIONS } from "../readingHelpers";
import { QuotesSection } from "./QuotesSection";
import { ReadingHistory } from "./ReadingHistory";
import { ReadingProgressSection } from "./ReadingProgressSection";

export function BookDetailDrawer({
  isOpen,
  book = null,
  loading = false,
  actionBusy = false,
  error = "",
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
  onSaveProgress,
  onAddQuote,
  onDeleteQuote,
}) {
  const statusMeta = BOOK_STATUS_META[book?.status] || BOOK_STATUS_META.want_to_read;

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={book?.title || "Book Details"}>
      {loading && !book ? (
        <div className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !book ? (
        <p className="text-sm text-ink-muted">Select a book to view details.</p>
      ) : (
        <div className="space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              {book.author && (
                <p className="text-sm font-medium text-ink-secondary">{book.author}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={statusMeta.badge}>{statusMeta.label}</Badge>
                {book.started_at && (
                  <span className="text-xs text-ink-muted">Started {book.started_at}</span>
                )}
                {book.completed_at && (
                  <span className="text-xs text-ink-muted">Completed {book.completed_at}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => onEdit(book)}>
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </Button>
              <Button type="button" size="sm" variant="danger" onClick={() => onDelete(book)}>
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button>
            </div>
          </div>

          <Select
            id="detail-book-status"
            label="Lifecycle Status"
            value={book.status}
            disabled={actionBusy}
            onChange={(e) => onStatusChange(e.target.value)}
          >
            {BOOK_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <ReadingProgressSection
            book={book}
            busy={actionBusy}
            onSaveProgress={onSaveProgress}
          />

          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Private Notes
            </h3>
            {book.personal_notes ? (
              <p className="whitespace-pre-wrap rounded-md border border-border-soft bg-surface-muted/40 p-3 text-xs text-ink">
                {book.personal_notes}
              </p>
            ) : (
              <p className="text-xs text-ink-muted">
                No private notes added yet. Use Edit to add personal reflections.
              </p>
            )}
          </section>

          <QuotesSection
            quotes={book.quotes || []}
            totalPages={book.total_pages}
            busy={actionBusy}
            onAddQuote={onAddQuote}
            onDeleteQuote={onDeleteQuote}
          />

          <ReadingHistory logs={book.progress_logs || []} />
        </div>
      )}
    </Drawer>
  );
}
