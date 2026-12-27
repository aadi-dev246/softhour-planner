import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FolderCog,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Input } from "../../../components/ui/Input";
import { Select } from "../../../components/ui/Select";
import { Skeleton } from "../../../components/ui/Skeleton";
import {
  PAYMENT_METHOD_LABELS,
  getPaginationMeta,
  getTransactionBadgeMeta,
  hasActiveTransactionFilters,
} from "../utils/budgetHelpers";
import { formatMoneyDisplay } from "../utils/currency";

const PAYMENT_METHODS = Object.entries(PAYMENT_METHOD_LABELS);

export function TransactionListPanel({
  transactions = [],
  totalCount = 0,
  page = 1,
  pageSize = 20,
  onPageChange,
  filters,
  onFilterChange,
  onClearFilters,
  categories = [],
  loading = false,
  error = "",
  onRetry,
  onAddClick,
  onManageCategoriesClick,
  onEditClick,
  onDeleteConfirm,
  monthLabel,
}) {
  const [deletingTx, setDeletingTx] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const activeFilters = hasActiveTransactionFilters(filters);
  const usingCustomRange = Boolean(filters?.start_date || filters?.end_date);
  const pagination = getPaginationMeta(totalCount, page, pageSize);

  const handleConfirmDelete = async () => {
    if (!deletingTx) return;
    setDeleteLoading(true);
    try {
      await onDeleteConfirm(deletingTx);
      setDeletingTx(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Transactions · {usingCustomRange ? "Custom date range" : monthLabel}
          </h2>
          <p className="text-xs text-ink-secondary">
            {totalCount === 0
              ? "No matching records"
              : `Showing ${pagination.startItem}–${pagination.endItem} of ${totalCount} ${
                  totalCount === 1 ? "result" : "results"
                }`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onManageCategoriesClick && (
            <Button variant="secondary" size="sm" onClick={onManageCategoriesClick}>
              <FolderCog className="h-4 w-4" />
              Categories
            </Button>
          )}
          <Button size="sm" onClick={onAddClick}>
            <Plus className="h-4 w-4" />
            Add transaction
          </Button>
        </div>
      </div>

      {/* Search, Filters & Sort */}
      <Card padding="compact" className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <label htmlFor="tx-search" className="sr-only">
              Search transactions
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="tx-search"
              type="search"
              placeholder="Search description, notes, or category..."
              value={filters.search}
              onChange={(e) => onFilterChange("search", e.target.value)}
              className="w-full rounded-md border border-border-soft bg-surface-muted py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          <Select
            id="tx-filter-type"
            aria-label="Filter by transaction type"
            value={filters.type}
            onChange={(e) => onFilterChange("type", e.target.value)}
          >
            <option value="">All types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
            <option value="refund">Refund</option>
          </Select>

          <Select
            id="tx-sort"
            aria-label="Sort transactions"
            value={filters.sort}
            onChange={(e) => onFilterChange("sort", e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest_amount">Highest amount</option>
            <option value="lowest_amount">Lowest amount</option>
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            id="tx-filter-category"
            label="Category"
            value={filters.category_id}
            onChange={(e) => onFilterChange("category_id", e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name} ({cat.type}
                {cat.is_archived ? ", archived" : ""})
              </option>
            ))}
          </Select>

          <Select
            id="tx-filter-payment"
            label="Payment Method"
            value={filters.payment_method}
            onChange={(e) => onFilterChange("payment_method", e.target.value)}
          >
            <option value="">All payment methods</option>
            {PAYMENT_METHODS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>

          <Input
            id="tx-filter-start"
            label="From Date"
            type="date"
            value={filters.start_date}
            onChange={(e) => onFilterChange("start_date", e.target.value)}
          />

          <Input
            id="tx-filter-end"
            label="To Date"
            type="date"
            value={filters.end_date}
            onChange={(e) => onFilterChange("end_date", e.target.value)}
          />
        </div>

        {activeFilters && (
          <div className="flex justify-end pt-1">
            <Button variant="ghost" size="sm" onClick={onClearFilters}>
              <X className="h-3.5 w-3.5" />
              Clear all filters
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <Card>
          <div className="space-y-3" aria-busy="true" aria-label="Loading transactions">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        </Card>
      ) : error ? (
        <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-ink">Could not load transactions</p>
            <p className="mt-0.5 text-xs text-ink-secondary">{error}</p>
          </div>
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          )}
        </Card>
      ) : transactions.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={
            activeFilters
              ? "No transactions match your filters"
              : "No transactions recorded for this month"
          }
          description={
            activeFilters
              ? "Try broadening your search, date range, or category filters."
              : "Log your first income, expense, or refund entry to keep your monthly budget accurate."
          }
          action={
            activeFilters ? (
              <Button variant="secondary" size="sm" onClick={onClearFilters}>
                Clear all filters
              </Button>
            ) : (
              <Button size="sm" onClick={onAddClick}>
                <Plus className="h-4 w-4" />
                Add transaction
              </Button>
            )
          }
        />
      ) : (
        <>
          <Card padding="compact">
            <ul className="divide-y divide-border-soft">
              {transactions.map((tx) => {
                const meta = getTransactionBadgeMeta(tx.type);
                const paymentLabel =
                  PAYMENT_METHOD_LABELS[tx.payment_method] || tx.payment_method;
                return (
                  <li
                    key={tx.id}
                    className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: tx.category_color || "#6D8B74" }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-ink">
                            {tx.description || tx.category_name}
                          </p>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {tx.category_name} · {tx.transaction_date} · {paymentLabel}
                        </p>
                        {tx.notes && (
                          <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                            {tx.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          tx.type === "income"
                            ? "text-success"
                            : tx.type === "refund"
                              ? "text-water"
                              : "text-ink"
                        }`}
                      >
                        {meta.prefix}
                        {formatMoneyDisplay(tx.amount, tx.currency)}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Edit ${tx.description || tx.category_name}`}
                          onClick={() => onEditClick(tx)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${tx.description || tx.category_name}`}
                          onClick={() => setDeletingTx(tx)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          {pagination.totalPages > 1 && (
            <div
              className="flex items-center justify-between rounded-md border border-border-soft bg-surface px-4 py-2.5"
              role="navigation"
              aria-label="Transaction pagination"
            >
              <span className="text-xs text-ink-secondary">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!pagination.hasPrev}
                  onClick={() => onPageChange(pagination.page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!pagination.hasNext}
                  onClick={() => onPageChange(pagination.page + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        isOpen={Boolean(deletingTx)}
        onClose={() => !deleteLoading && setDeletingTx(null)}
        onConfirm={handleConfirmDelete}
        loading={deleteLoading}
        title="Delete transaction?"
        message={
          deletingTx
            ? `This will permanently remove "${
                deletingTx.description || deletingTx.category_name
              }" (${formatMoneyDisplay(
                deletingTx.amount,
                deletingTx.currency
              )}) and recalculate your monthly totals. Expenses with linked refunds cannot be deleted until those refunds are removed first.`
            : ""
        }
      />
    </div>
  );
}
