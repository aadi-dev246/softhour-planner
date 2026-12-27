import { useEffect, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import { Textarea } from "../../../components/ui/Textarea";
import {
  BOOK_STATUS_OPTIONS,
  buildBookFormInitialState,
  validateAndBuildBookPayload,
} from "../readingHelpers";

export function BookFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialBook = null,
  submitting = false,
}) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState("want_to_read");
  const [totalPages, setTotalPages] = useState("");
  const [currentPage, setCurrentPage] = useState("0");
  const [rating, setRating] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [personalNotes, setPersonalNotes] = useState("");
  const [startedAt, setStartedAt] = useState("");
  const [completedAt, setCompletedAt] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    const init = buildBookFormInitialState(initialBook);
    setTitle(init.title);
    setAuthor(init.author);
    setStatus(init.status);
    setTotalPages(init.totalPages);
    setCurrentPage(init.currentPage);
    setRating(init.rating);
    setCoverImageUrl(init.coverImageUrl);
    setPersonalNotes(init.personalNotes);
    setStartedAt(init.startedAt);
    setCompletedAt(init.completedAt);
  }, [isOpen, initialBook]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const { error: validationError, payload } = validateAndBuildBookPayload({
      title,
      author,
      status,
      totalPages,
      currentPage,
      rating,
      coverImageUrl,
      personalNotes,
      startedAt,
      completedAt,
    });

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err.message || "Unable to save book.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialBook ? "Edit Book" : "Add Book"}
      description="Track your reading journey and personal reflections privately."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {error}
          </div>
        )}

        <Input
          id="book-title"
          label="Title"
          placeholder="e.g., The Secret Garden"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="book-author"
            label="Author (Optional)"
            placeholder="e.g., Frances Hodgson Burnett"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            maxLength={150}
          />
          <Select
            id="book-status"
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {BOOK_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            id="book-current-page"
            label="Current Page"
            type="number"
            min={0}
            max={50000}
            step={1}
            value={currentPage}
            onChange={(e) => setCurrentPage(e.target.value)}
          />
          <Input
            id="book-total-pages"
            label="Total Pages (Optional)"
            type="number"
            min={1}
            max={50000}
            step={1}
            placeholder="Unknown"
            value={totalPages}
            onChange={(e) => setTotalPages(e.target.value)}
          />
          <Select
            id="book-rating"
            label="Rating (Optional)"
            value={rating}
            onChange={(e) => setRating(e.target.value)}
          >
            <option value="">No rating</option>
            <option value="5">5 — Loved it</option>
            <option value="4">4 — Great</option>
            <option value="3">3 — Good</option>
            <option value="2">2 — Okay</option>
            <option value="1">1 — Not for me</option>
          </Select>
        </div>

        <Input
          id="book-cover-url"
          label="Cover Image URL (Optional)"
          type="url"
          placeholder="https://example.com/cover.jpg"
          value={coverImageUrl}
          onChange={(e) => setCoverImageUrl(e.target.value)}
          maxLength={500}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="book-started-at"
            label="Started Date (Optional)"
            type="date"
            value={startedAt}
            onChange={(e) => setStartedAt(e.target.value)}
          />
          <Input
            id="book-completed-at"
            label="Completed Date (Optional)"
            type="date"
            value={completedAt}
            onChange={(e) => setCompletedAt(e.target.value)}
          />
        </div>

        <Textarea
          id="book-personal-notes"
          label="Private Notes (Optional)"
          placeholder="Your personal thoughts and takeaways..."
          rows={3}
          value={personalNotes}
          onChange={(e) => setPersonalNotes(e.target.value)}
          maxLength={10000}
        />

        <div className="flex justify-end gap-2.5 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving..." : initialBook ? "Save Changes" : "Add Book"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
