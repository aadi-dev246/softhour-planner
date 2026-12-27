import { useEffect, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { formatProgressLabel, validateProgressUpdate } from "../readingHelpers";

export function ReadingProgressSection({ book, busy = false, onSaveProgress }) {
  const [pageInput, setPageInput] = useState(String(book?.current_page ?? 0));
  const [noteInput, setNoteInput] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setPageInput(String(book?.current_page ?? 0));
    setNoteInput("");
    setError("");
  }, [book?.id, book?.current_page]);

  const hasKnownTotal = book?.total_pages != null && book.total_pages > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const { error: valError, value } = validateProgressUpdate(pageInput, book?.total_pages);
    if (valError) {
      setError(valError);
      return;
    }
    try {
      await onSaveProgress({
        current_page: value,
        note: noteInput.trim() || null,
      });
      setNoteInput("");
    } catch (err) {
      setError(err.message || "Unable to update reading progress.");
    }
  };

  return (
    <section className="space-y-3 rounded-md border border-border-soft bg-surface-muted/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Reading Progress
        </h3>
        <span className="text-xs font-medium text-ink-secondary">
          {formatProgressLabel(book.current_page, book.total_pages, book.progress_pct)}
        </span>
      </div>

      {hasKnownTotal && (
        <ProgressBar
          value={book.current_page}
          max={book.total_pages}
          tone={book.status === "completed" ? "success" : "accent"}
          ariaLabel={`${book.title} progress`}
        />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Input
            id="reading-progress-page"
            label="Current Page"
            type="number"
            min={0}
            max={hasKnownTotal ? book.total_pages : 50000}
            step={1}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            required
          />
          <Input
            id="reading-progress-note"
            label="Session Note (Optional)"
            placeholder="e.g., Finished chapter 4"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            maxLength={300}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-ink-muted">
            Change status to Completed explicitly when finished.
          </p>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? "Saving..." : "Update Progress"}
          </Button>
        </div>
      </form>
    </section>
  );
}
