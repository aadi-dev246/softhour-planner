import { useEffect, useState } from "react";
import { Info, Plus, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Skeleton } from "../../../components/ui/Skeleton";
import {
  clampProgressPercent,
  formatMoneyDisplay,
  getCurrencyConfig,
  validateDecimalInput,
} from "../utils/currency";

export function GoalContributionsModal({
  isOpen,
  onClose,
  goal,
  contributions = [],
  loadingContributions = false,
  onAddContribution,
  onDeleteContribution,
  defaultDate,
}) {
  const currency = goal?.currency || "INR";
  const currencyMeta = getCurrencyConfig(currency);

  const [amount, setAmount] = useState("");
  const [contributionDate, setContributionDate] = useState(defaultDate || "");
  const [note, setNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [deletingContrib, setDeletingContrib] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setAmount("");
    setContributionDate(defaultDate || "");
    setNote("");
    setFieldErrors({});
    setFormError("");
    setDeletingContrib(null);
  }, [isOpen, goal?.id, defaultDate]);

  if (!goal) return null;

  const isActive = goal.status === "active";
  const isArchived = goal.status === "archived";
  const progressVal = clampProgressPercent(goal.progress_percent);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (submitting || !isActive) return;
    setFieldErrors({});
    setFormError("");

    const errors = {};
    const amountCheck = validateDecimalInput(amount, currency);
    if (!amountCheck.valid) {
      errors.amount = amountCheck.error;
    }
    if (!contributionDate) {
      errors.contribution_date = "Contribution date is required.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      await onAddContribution(goal.id, {
        amount: amountCheck.normalized,
        currency,
        contribution_date: contributionDate,
        note: note.trim() || null,
      });
      setAmount("");
      setNote("");
    } catch (err) {
      setFormError(err.message || "Unable to record contribution.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingContrib) return;
    setDeleting(true);
    try {
      await onDeleteContribution(goal.id, deletingContrib.id);
      setDeletingContrib(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={goal.name}
        description="Savings goal progress and contribution history"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-5">
          <div className="rounded-md border border-border-soft bg-surface-muted/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-ink">
                {formatMoneyDisplay(goal.saved_amount, currency)}{" "}
                <span className="font-normal text-ink-muted">
                  of {formatMoneyDisplay(goal.target_amount, currency)}
                </span>
              </div>
              <Badge
                variant={
                  goal.status === "completed"
                    ? "success"
                    : goal.status === "archived"
                      ? "warning"
                      : "water"
                }
              >
                {goal.status === "completed"
                  ? "Completed"
                  : goal.status === "archived"
                    ? "Archived"
                    : `${goal.progress_percent}%`}
              </Badge>
            </div>

            <div className="mt-2.5">
              <ProgressBar
                value={progressVal}
                max={100}
                tone={goal.status === "completed" ? "success" : "water"}
                ariaLabel={`${goal.name} savings progress`}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
              <span>
                Remaining: {formatMoneyDisplay(goal.remaining_amount, currency)}
              </span>
              {goal.target_date && <span>Target date: {goal.target_date}</span>}
            </div>
          </div>

          {isActive ? (
            <form
              onSubmit={handleAdd}
              className="space-y-3 rounded-md border border-border-soft bg-surface-muted/30 p-3.5"
            >
              <h3 className="text-sm font-semibold text-ink">Add Contribution</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="contrib-amount"
                  label={`Amount (${currencyMeta.symbol})`}
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  error={fieldErrors.amount}
                  required
                />
                <Input
                  id="contrib-date"
                  label="Date"
                  type="date"
                  value={contributionDate}
                  onChange={(e) => setContributionDate(e.target.value)}
                  error={fieldErrors.contribution_date}
                  required
                />
              </div>

              <Input
                id="contrib-note"
                label="Note (optional)"
                type="text"
                maxLength={255}
                placeholder="e.g., Monthly savings transfer"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              <p className="flex items-start gap-2 text-xs text-ink-secondary">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-water" />
                <span>
                  Contributions are tracked separately from expenses and do not count as
                  income.
                </span>
              </p>

              {formError && (
                <p role="alert" className="text-xs text-danger">
                  {formError}
                </p>
              )}

              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={submitting}>
                  <Plus className="h-4 w-4" />
                  {submitting ? "Adding..." : "Record contribution"}
                </Button>
              </div>
            </form>
          ) : (
            <p className="rounded-md border border-border-soft bg-surface-muted/40 px-3.5 py-2.5 text-xs text-ink-secondary">
              {goal.status === "completed"
                ? "This goal has reached its target. Remove a contribution below if you need to reopen it."
                : "This goal is archived. Restore it before adding or modifying contributions."}
            </p>
          )}

          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Contribution History</h3>
            {loadingContributions ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : contributions.length === 0 ? (
              <p className="rounded-md border border-border-soft bg-surface-muted/30 px-3.5 py-4 text-center text-xs text-ink-muted">
                No contributions recorded yet.
              </p>
            ) : (
              <ul className="max-h-56 divide-y divide-border-soft overflow-y-auto rounded-md border border-border-soft">
                {contributions.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        {formatMoneyDisplay(c.amount, c.currency)}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {c.contribution_date}
                        {c.note ? ` · ${c.note}` : ""}
                      </p>
                    </div>
                    {!isArchived && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete contribution of ${formatMoneyDisplay(
                          c.amount,
                          c.currency
                        )}`}
                        onClick={() => setDeletingContrib(c)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingContrib)}
        onClose={() => !deleting && setDeletingContrib(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Remove contribution?"
        confirmLabel="Remove"
        message={
          deletingContrib
            ? `Remove this ${formatMoneyDisplay(
                deletingContrib.amount,
                deletingContrib.currency
              )} contribution? Goal progress and monthly savings totals will recalculate immediately.`
            : ""
        }
      />
    </>
  );
}
