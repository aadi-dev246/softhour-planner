import { useState } from "react";
import { BookOpen, Star } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import {
  BOOK_STATUS_META,
  formatProgressLabel,
  isSafeHttpUrl,
} from "../readingHelpers";

export function BookCard({ book, onOpen }) {
  const [imgFailed, setImgFailed] = useState(false);
  const statusMeta = BOOK_STATUS_META[book.status] || BOOK_STATUS_META.want_to_read;
  const showCover = isSafeHttpUrl(book.cover_image_url) && !imgFailed;
  const hasKnownTotal = book.total_pages != null && book.total_pages > 0;

  return (
    <Card className="flex flex-col justify-between gap-4 p-4">
      <div className="flex gap-3.5">
        <div className="flex h-24 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-soft bg-surface-muted">
          {showCover ? (
            <img
              src={book.cover_image_url}
              alt={`Cover of ${book.title}`}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <BookOpen className="h-6 w-6 text-accent/70" strokeWidth={1.5} />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-start justify-between gap-1.5">
            <h3 className="line-clamp-2 font-display text-base font-semibold text-ink">
              {book.title}
            </h3>
            <Badge variant={statusMeta.badge}>{statusMeta.label}</Badge>
          </div>

          {book.author && (
            <p className="truncate text-xs text-ink-secondary">{book.author}</p>
          )}

          {book.rating != null && (
            <div
              className="flex items-center gap-0.5 text-warning"
              aria-label={`Rated ${book.rating} out of 5`}
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`h-3.5 w-3.5 ${
                    star <= book.rating ? "fill-current" : "text-border-strong"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-border-soft pt-3">
        <div className="flex items-center justify-between text-xs text-ink-secondary">
          <span>
            {formatProgressLabel(book.current_page, book.total_pages, book.progress_pct)}
          </span>
        </div>
        {hasKnownTotal && (
          <ProgressBar
            value={book.current_page}
            max={book.total_pages}
            tone={book.status === "completed" ? "success" : "accent"}
            height="sm"
            ariaLabel={`${book.title} reading progress`}
          />
        )}
        <div className="pt-1">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpen(book)}
            className="w-full"
          >
            Open Details
          </Button>
        </div>
      </div>
    </Card>
  );
}
