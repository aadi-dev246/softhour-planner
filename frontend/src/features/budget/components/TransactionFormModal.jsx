import { useEffect, useMemo, useState } from "react";
import { Info } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import { Textarea } from "../../../components/ui/Textarea";
import {
  PAYMENT_METHOD_LABELS,
  computeRefundAvailability,
  generateClientRequestId,
} from "../utils/budgetHelpers";
import {
  compareDecimalStrings,
  formatMoneyDisplay,
  getCurrencyConfig,
  validateDecimalInput,
} from "../utils/currency";

const PAYMENT_METHODS = Object.entries(PAYMENT_METHOD_LABELS);

export function TransactionFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialTransaction = null,
  categories = [],
  expenseTransactions = [],
  refundTransactions = [],
  currency = "INR",
  defaultDate,
  submitting = false,
}) {
  const isEditing = Boolean(initialTransaction);
  const currencyMeta = getCurrencyConfig(currency);

  const [type, setType] = useState("expense");
  const [categoryId, setCategoryId] = useState("");
  const [relatedTxId, setRelatedTxId] = useState("");
  const [amount, setAmount] = useState("");
  const [transactionDate, setTransactionDate] = useState(defaultDate || "");
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [clientRequestId, setClientRequestId] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setFieldErrors({});
    setFormError("");
    if (initialTransaction) {
      setType(initialTransaction.type);
      setCategoryId(String(initialTransaction.category_id));
      setRelatedTxId(
        initialTransaction.related_transaction_id
          ? String(initialTransaction.related_transaction_id)
          : ""
      );
      setAmount(String(initialTransaction.amount));
      setTransactionDate(initialTransaction.transaction_date);
      setPaymentMethod(initialTransaction.payment_method || "other");
      setDescription(initialTransaction.description || "");
      setNotes(initialTransaction.notes || "");
      setClientRequestId("");
    } else {
      setType("expense");
      const firstExpenseCat = categories.find((c) => c.type === "expense" && !c.is_archived);
      setCategoryId(firstExpenseCat ? String(firstExpenseCat.id) : "");
      setRelatedTxId("");
      setAmount("");
      setTransactionDate(defaultDate || "");
      setPaymentMethod("upi");
      setDescription("");
      setNotes("");
      setClientRequestId(generateClientRequestId());
    }
  }, [isOpen, initialTransaction, categories, defaultDate]);

  const eligibleExpenses = useMemo(() => {
    return expenseTransactions
      .filter((tx) => tx.type === "expense")
      .map((tx) => {
        const availability = computeRefundAvailability(
          tx,
          refundTransactions,
          initialTransaction?.id ?? null
        );
        return { tx, availability };
      })
      .filter(
        ({ tx, availability }) =>
          !availability.isFullyRefunded ||
          (initialTransaction?.related_transaction_id === tx.id)
      );
  }, [expenseTransactions, refundTransactions, initialTransaction?.id, initialTransaction?.related_transaction_id]);

  const selectedParentExpense = useMemo(() => {
    if (type !== "refund" || !relatedTxId) return null;
    return eligibleExpenses.find((item) => String(item.tx.id) === String(relatedTxId)) || null;
  }, [type, relatedTxId, eligibleExpenses]);

  const filteredCategories = useMemo(() => {
    const targetCatType = type === "income" ? "income" : "expense";
    return categories.filter((c) => {
      if (c.type !== targetCatType) return false;
      if (c.is_archived && String(c.id) !== String(categoryId)) return false;
      return true;
    });
  }, [categories, type, categoryId]);

  const handleTypeChange = (nextType) => {
    setType(nextType);
    setFieldErrors({});
    setFormError("");
    if (nextType === "refund") {
      const firstEligible = eligibleExpenses[0];
      if (firstEligible) {
        setRelatedTxId(String(firstEligible.tx.id));
        setCategoryId(String(firstEligible.tx.category_id));
      } else {
        setRelatedTxId("");
      }
      return;
    }
    setRelatedTxId("");
    const firstMatching = categories.find(
      (c) => c.type === nextType && !c.is_archived
    );
    setCategoryId(firstMatching ? String(firstMatching.id) : "");
  };

  const handleRelatedExpenseChange = (nextId) => {
    setRelatedTxId(nextId);
    const match = eligibleExpenses.find((item) => String(item.tx.id) === String(nextId));
    if (match) {
      setCategoryId(String(match.tx.category_id));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");

    const errors = {};
    const amountCheck = validateDecimalInput(amount, currency);
    if (!amountCheck.valid) {
      errors.amount = amountCheck.error;
    }

    if (!transactionDate) {
      errors.transaction_date = "Transaction date is required.";
    }

    if (type === "refund") {
      if (!relatedTxId) {
        errors.related_transaction_id = "Select the original expense being refunded.";
      } else if (
        amountCheck.valid &&
        selectedParentExpense &&
        compareDecimalStrings(
          amountCheck.normalized,
          selectedParentExpense.availability.remainingRefundable,
          currency
        ) > 0
      ) {
        errors.amount = `Refund cannot exceed the remaining refundable amount (${formatMoneyDisplay(
          selectedParentExpense.availability.remainingRefundable,
          currency
        )}).`;
      }
    }

    if (!categoryId) {
      errors.category_id = "Select a category.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const payload = {
      type,
      category_id: Number(categoryId),
      amount: amountCheck.normalized,
      transaction_date: transactionDate,
      payment_method: paymentMethod,
      description: description.trim() || null,
      notes: notes.trim() || null,
      ...(type === "refund"
        ? { related_transaction_id: Number(relatedTxId) }
        : {}),
      ...(!isEditing ? { currency, client_request_id: clientRequestId } : {}),
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setFormError(err.message || "Unable to save transaction.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Edit Transaction" : "Add Transaction"}
      description={
        isEditing
          ? "Update transaction details. Backend rules protect refund and category integrity."
          : `Amounts are recorded in ${currencyMeta.code} (${currencyMeta.symbol}).`
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Transaction type">
          {[
            { value: "expense", label: "Expense" },
            { value: "income", label: "Income" },
            { value: "refund", label: "Refund" },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={type === opt.value}
              onClick={() => handleTypeChange(opt.value)}
              className={`rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                type === opt.value
                  ? "border-accent bg-accent text-white"
                  : "border-border-soft bg-surface-muted text-ink-secondary hover:text-ink"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {type === "refund" && (
          <div className="space-y-3 rounded-md border border-water/30 bg-water/10 p-3.5">
            <Select
              id="tx-related-expense"
              label="Original Expense"
              value={relatedTxId}
              onChange={(e) => handleRelatedExpenseChange(e.target.value)}
              error={fieldErrors.related_transaction_id}
            >
              <option value="">
                {eligibleExpenses.length === 0
                  ? "No refundable expenses found"
                  : "Select original expense..."}
              </option>
              {eligibleExpenses.map(({ tx, availability }) => (
                <option key={tx.id} value={tx.id}>
                  {tx.transaction_date} · {tx.description || tx.category_name} (
                  {formatMoneyDisplay(tx.amount, tx.currency)} · left{" "}
                  {formatMoneyDisplay(availability.remainingRefundable, tx.currency)})
                </option>
              ))}
            </Select>

            {selectedParentExpense && (
              <div className="grid grid-cols-3 gap-2 rounded-sm bg-surface/80 p-2.5 text-xs">
                <div>
                  <span className="text-ink-muted">Original</span>
                  <p className="font-semibold text-ink">
                    {formatMoneyDisplay(selectedParentExpense.availability.originalAmount, currency)}
                  </p>
                </div>
                <div>
                  <span className="text-ink-muted">Refunded</span>
                  <p className="font-semibold text-ink">
                    {formatMoneyDisplay(selectedParentExpense.availability.alreadyRefunded, currency)}
                  </p>
                </div>
                <div>
                  <span className="text-ink-muted">Remaining</span>
                  <p className="font-semibold text-water">
                    {formatMoneyDisplay(
                      selectedParentExpense.availability.remainingRefundable,
                      currency
                    )}
                  </p>
                </div>
              </div>
            )}

            <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-secondary">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-water" />
              <span>
                Refunds are recorded in the month of the refund date and reduce net expenses
                without counting as income.
              </span>
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="tx-amount"
            label={`Amount (${currencyMeta.symbol})`}
            type="text"
            inputMode="decimal"
            placeholder={currencyMeta.decimals === 2 ? "0.00" : "0"}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={fieldErrors.amount}
            required
          />

          <Input
            id="tx-date"
            label="Transaction Date"
            type="date"
            value={transactionDate}
            onChange={(e) => setTransactionDate(e.target.value)}
            error={fieldErrors.transaction_date}
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="tx-category"
            label={type === "refund" ? "Category (matches original expense)" : "Category"}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={type === "refund"}
            error={fieldErrors.category_id}
          >
            <option value="">Select category...</option>
            {filteredCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
                {cat.is_archived ? " (Archived)" : ""}
              </option>
            ))}
          </Select>

          <Select
            id="tx-payment-method"
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            {PAYMENT_METHODS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        <Input
          id="tx-description"
          label="Description"
          type="text"
          maxLength={255}
          placeholder={
            type === "refund"
              ? "e.g., Partial order refund"
              : type === "income"
                ? "e.g., Monthly salary"
                : "e.g., Weekly groceries"
          }
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <Textarea
          id="tx-notes"
          label="Notes (optional)"
          rows={2}
          maxLength={2000}
          placeholder="Private details or receipt reference..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {formError && (
          <p
            role="alert"
            className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {formError}
          </p>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" type="button" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : isEditing
                ? "Save changes"
                : `Add ${type}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
