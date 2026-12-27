import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { BookOpen, Plus, Search } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Select } from "../../../components/ui/Select";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import { getPageTransition } from "../../../lib/motion";
import { shouldNotifyReward } from "../../garden/gardenHelpers";
import { BookCard } from "../components/BookCard";
import { BookDetailDrawer } from "../components/BookDetailDrawer";
import { BookFormModal } from "../components/BookFormModal";
import { ReadingSummaryCards } from "../components/ReadingSummaryCards";
import { readingApi } from "../readingApi";
import { BOOK_SORT_OPTIONS } from "../readingHelpers";

const FILTER_TABS = [
  { key: "", label: "All" },
  { key: "currently_reading", label: "Currently Reading" },
  { key: "want_to_read", label: "Want to Read" },
  { key: "paused", label: "Paused" },
  { key: "completed", label: "Completed" },
];

const PAGE_SIZE = 12;

export function ReadingLibraryPage() {
  const { reducedMotion } = useTheme();
  const { addToast } = useToast();
  const transition = getPageTransition(reducedMotion);

  const [books, setBooks] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({
    want_to_read: 0,
    currently_reading: 0,
    completed: 0,
    paused: 0,
  });
  const [pagesThisMonth, setPagesThisMonth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("updated_desc");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [formBusy, setFormBusy] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("action") === "create") {
      setEditingBook(null);
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [deletingBook, setDeletingBook] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const listRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);

  const notifyRewardIfEarned = useCallback(
    (award) => {
      if (!shouldNotifyReward(award)) return;
      addToast({
        title: `+${award.points_awarded} Growth Points`,
        description:
          award.newly_unlocked_achievements?.length > 0
            ? `Achievement unlocked! Garden Stage ${award.tree_stage}: ${award.stage_name}`
            : `Garden Stage ${award.tree_stage}: ${award.stage_name}`,
        tone: "sage",
      });
    },
    [addToast]
  );

  const loadLibrary = useCallback(async () => {
    const reqId = ++listRequestIdRef.current;
    setLoading(true);
    setError("");
    try {
      const [listData, summaryData] = await Promise.all([
        readingApi.listBooks({
          status: statusFilter || undefined,
          q: searchQuery || undefined,
          sort: sortBy,
          page,
          pageSize: PAGE_SIZE,
        }),
        readingApi.getSummary(),
      ]);
      if (reqId !== listRequestIdRef.current) return;
      setBooks(listData.items || []);
      setTotal(listData.total || 0);
      setCounts(
        listData.summary || {
          want_to_read: 0,
          currently_reading: 0,
          completed: 0,
          paused: 0,
        }
      );
      setPagesThisMonth(summaryData?.pages_read_this_month ?? 0);
    } catch (err) {
      if (reqId !== listRequestIdRef.current) return;
      setError(err.message || "Unable to load your reading library.");
    } finally {
      if (reqId === listRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [statusFilter, searchQuery, sortBy, page]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const loadBookDetail = useCallback(async (bookId) => {
    const reqId = ++detailRequestIdRef.current;
    setDetailLoading(true);
    setDetailError("");
    try {
      const detail = await readingApi.getBook(bookId);
      if (reqId !== detailRequestIdRef.current) return;
      setSelectedBook(detail);
    } catch (err) {
      if (reqId !== detailRequestIdRef.current) return;
      setDetailError(err.message || "Unable to load book details.");
    } finally {
      if (reqId === detailRequestIdRef.current) {
        setDetailLoading(false);
      }
    }
  }, []);

  const handleOpenDetail = (book) => {
    setSelectedBook(book);
    setDetailOpen(true);
    loadBookDetail(book.id);
  };

  const handleSaveBook = async (payload) => {
    if (formBusy) return;
    setFormBusy(true);
    try {
      let saved;
      if (editingBook) {
        saved = await readingApi.updateBook(editingBook.id, payload);
        addToast({ title: "Book updated", tone: "sage" });
      } else {
        saved = await readingApi.createBook(payload);
        addToast({ title: "Book added to library", tone: "sage" });
      }
      notifyRewardIfEarned(saved.garden_award);
      setFormOpen(false);
      setEditingBook(null);
      await loadLibrary();
      if (detailOpen && selectedBook?.id === saved.id) {
        await loadBookDetail(saved.id);
      }
    } finally {
      setFormBusy(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    if (!selectedBook || nextStatus === selectedBook.status || detailBusy) return;
    setDetailBusy(true);
    setDetailError("");
    try {
      const updated = await readingApi.updateBook(selectedBook.id, { status: nextStatus });
      notifyRewardIfEarned(updated.garden_award);
      addToast({ title: "Reading status updated", tone: "sage" });
      await Promise.all([loadBookDetail(selectedBook.id), loadLibrary()]);
    } catch (err) {
      setDetailError(err.message || "Unable to update book status.");
    } finally {
      setDetailBusy(false);
    }
  };

  const handleSaveProgress = async (payload) => {
    if (!selectedBook || detailBusy) return;
    setDetailBusy(true);
    setDetailError("");
    try {
      await readingApi.updateProgress(selectedBook.id, payload);
      addToast({ title: "Reading progress saved", tone: "sage" });
      await Promise.all([loadBookDetail(selectedBook.id), loadLibrary()]);
    } finally {
      setDetailBusy(false);
    }
  };

  const handleAddQuote = async (payload) => {
    if (!selectedBook || detailBusy) return;
    setDetailBusy(true);
    try {
      await readingApi.createQuote(selectedBook.id, payload);
      addToast({ title: "Quote saved", tone: "sage" });
      await loadBookDetail(selectedBook.id);
    } finally {
      setDetailBusy(false);
    }
  };

  const handleDeleteQuote = async (quoteId) => {
    if (!selectedBook || detailBusy) return;
    setDetailBusy(true);
    try {
      await readingApi.deleteQuote(selectedBook.id, quoteId);
      addToast({ title: "Quote removed", tone: "sage" });
      await loadBookDetail(selectedBook.id);
    } finally {
      setDetailBusy(false);
    }
  };

  const handleConfirmDeleteBook = async () => {
    if (!deletingBook || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await readingApi.deleteBook(deletingBook.id);
      addToast({ title: `"${deletingBook.title}" removed`, tone: "sage" });
      if (selectedBook?.id === deletingBook.id) {
        setDetailOpen(false);
        setSelectedBook(null);
      }
      setDeletingBook(null);
      await loadLibrary();
    } catch (err) {
      setError(err.message || "Unable to delete book.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const totalBooksInLibrary =
    (counts.want_to_read || 0) +
    (counts.currently_reading || 0) +
    (counts.completed || 0) +
    (counts.paused || 0);
  const totalPagesCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(statusFilter || searchQuery.trim());

  return (
    <motion.div {...transition} className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Reading Library</h1>
          <p className="text-sm text-ink-secondary">
            Track your bookshelf, reading progress, and favorite passages at a gentle pace.
          </p>
        </div>

        <Button
          onClick={() => {
            setEditingBook(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Add Book</span>
        </Button>
      </div>

      <ReadingSummaryCards counts={counts} pagesThisMonth={pagesThisMonth} />

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter books by status">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent text-white"
                    : "border-border-soft bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              aria-label="Search books by title or author"
              placeholder="Search title or author..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-border-soft bg-surface-muted py-2 pl-8 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none sm:w-56"
            />
          </div>

          <Select
            id="reading-sort"
            aria-label="Sort books"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="sm:w-44"
          >
            {BOOK_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <span>{error}</span>
          <Button type="button" size="sm" variant="secondary" onClick={loadLibrary}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            totalBooksInLibrary === 0
              ? "Your bookshelf is waiting"
              : "No matching books found"
          }
          description={
            totalBooksInLibrary === 0
              ? "Add your first book to track pages read, private reflections, and favorite quotes."
              : "Try clearing your search or choosing another status filter."
          }
          actionLabel={totalBooksInLibrary === 0 ? "Add Your First Book" : hasFilters ? "Clear Filters" : undefined}
          onAction={
            totalBooksInLibrary === 0
              ? () => {
                  setEditingBook(null);
                  setFormOpen(true);
                }
              : hasFilters
                ? () => {
                    setStatusFilter("");
                    setSearchQuery("");
                    setPage(1);
                  }
                : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {books.map((book) => (
              <BookCard key={book.id} book={book} onOpen={handleOpenDetail} />
            ))}
          </div>

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-border-soft pt-4 text-xs text-ink-secondary">
              <span>
                Page {page} of {totalPagesCount} ({total} books)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={page >= totalPagesCount}
                  onClick={() => setPage((p) => Math.min(totalPagesCount, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <BookFormModal
        isOpen={formOpen}
        onClose={() => {
          if (!formBusy) {
            setFormOpen(false);
            setEditingBook(null);
          }
        }}
        onSubmit={handleSaveBook}
        initialBook={editingBook}
        submitting={formBusy}
      />

      <BookDetailDrawer
        isOpen={detailOpen}
        book={selectedBook}
        loading={detailLoading}
        actionBusy={detailBusy}
        error={detailError}
        onClose={() => {
          detailRequestIdRef.current += 1;
          setDetailOpen(false);
          setSelectedBook(null);
          setDetailError("");
        }}
        onEdit={(b) => {
          setEditingBook(b);
          setFormOpen(true);
        }}
        onDelete={(b) => setDeletingBook(b)}
        onStatusChange={handleStatusChange}
        onSaveProgress={handleSaveProgress}
        onAddQuote={handleAddQuote}
        onDeleteQuote={handleDeleteQuote}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingBook)}
        onClose={() => !deleteBusy && setDeletingBook(null)}
        onConfirm={handleConfirmDeleteBook}
        title="Delete Book"
        message={`Are you sure you want to delete "${deletingBook?.title}"? Your previously earned Growth Points will remain intact.`}
        loading={deleteBusy}
      />
    </motion.div>
  );
}
