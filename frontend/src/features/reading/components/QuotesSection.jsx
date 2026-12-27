import { useState } from "react";
import { Quote, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { Input } from "../../../components/ui/Input";
import { Textarea } from "../../../components/ui/Textarea";
import { validateQuoteInput } from "../readingHelpers";

export function QuotesSection({
  quotes = [],
  totalPages = null,
  busy = false,
  onAddQuote,
  onDeleteQuote,
}) {
  const [quoteText, setQuoteText] = useState("");
  const [pageNumber, setPageNumber] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [deletingQuote, setDeletingQuote] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const { error: valError, payload } = validateQuoteInput({
      quoteText,
      pageNumber,
      totalPages,
    });
    if (valError) {
      setError(valError);
      return;
    }
    try {
      await onAddQuote({
        ...payload,
        note: note.trim() || null,
      });
      setQuoteText("");
      setPageNumber("");
      setNote("");
    } catch (err) {
      setError(err.message || "Unable to save quote.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingQuote) return;
    setDeleteBusy(true);
    try {
      await onDeleteQuote(deletingQuote.id);
      setDeletingQuote(null);
    } catch (err) {
      setError(err.message || "Unable to delete quote.");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
        Favorite Quotes ({quotes.length})
      </h3>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5 rounded-md border border-border-soft p-3">
        <Textarea
          id="quote-text"
          label="Add Quote"
          placeholder="Save a memorable passage..."
          rows={2}
          value={quoteText}
          onChange={(e) => setQuoteText(e.target.value)}
          maxLength={5000}
        />
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Input
            id="quote-page"
            label="Page (Optional)"
            type="number"
            min={1}
            max={totalPages != null ? totalPages : 50000}
            step={1}
            value={pageNumber}
            onChange={(e) => setPageNumber(e.target.value)}
          />
          <Input
            id="quote-note"
            label="Note (Optional)"
            placeholder="Why it resonated..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" size="sm" variant="secondary" disabled={busy}>
            Save Quote
          </Button>
        </div>
      </form>

      {quotes.length === 0 ? (
        <p className="rounded-md bg-surface-muted/50 px-3 py-3 text-xs text-ink-muted">
          No favorite quotes saved yet.
        </p>
      ) : (
        <div className="space-y-2">
          {quotes.map((q) => (
            <div
              key={q.id}
              className="rounded-md border border-border-soft bg-surface-muted/30 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 gap-2">
                  <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <p className="whitespace-pre-wrap text-ink">{q.quote_text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingQuote(q)}
                  aria-label="Delete quote"
                  className="shrink-0 rounded-sm p-1 text-ink-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {(q.page_number != null || q.note) && (
                <p className="mt-1.5 pl-5 text-[11px] text-ink-muted">
                  {q.page_number != null ? `Page ${q.page_number}` : ""}
                  {q.page_number != null && q.note ? " · " : ""}
                  {q.note || ""}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deletingQuote)}
        onClose={() => !deleteBusy && setDeletingQuote(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Quote"
        message="Remove this quote from your private book notes?"
        loading={deleteBusy}
      />
    </section>
  );
}
