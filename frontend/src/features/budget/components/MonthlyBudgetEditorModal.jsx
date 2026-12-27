import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import {
  compareDecimalStrings,
  formatMoneyDisplay,
  getCurrencyConfig,
  sumDecimalStrings,
  validateNonNegativeDecimalInput,
} from "../utils/currency";

export function MonthlyBudgetEditorModal({
  isOpen,
  onClose,
  onSubmit,
  monthlyBudget,
  categories = [],
  monthLabel,
  preselectedCategoryId = null,
  submitting = false,
}) {
  const currency = monthlyBudget?.currency || "INR";
  const currencyMeta = getCurrencyConfig(currency);

  const [overallLimit, setOverallLimit] = useState("0.00");
  const [rows, setRows] = useState([]);
  const [selectedAddCatId, setSelectedAddCatId] = useState("");
  const [pendingRemoveRow, setPendingRemoveRow] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setFieldErrors({});
    setFormError("");
    setPendingRemoveRow(null);

    const existingAllocs = (monthlyBudget?.category_budgets || []).filter(
      (c) => c.allocated_amount !== null
    );
    const initialRows = existingAllocs.map((c) => ({
      category_id: c.category_id,
      category_name: c.category_name,
      category_color: c.category_color,
      is_archived: c.is_archived,
      is_saved: true,
      allocated_amount: String(c.allocated_amount),
    }));

    if (
      preselectedCategoryId &&
      !initialRows.some((r) => r.category_id === preselectedCategoryId)
    ) {
      const cat = categories.find((c) => c.id === preselectedCategoryId);
      if (cat && cat.type === "expense" && !cat.is_archived) {
        initialRows.push({
          category_id: cat.id,
          category_name: cat.name,
          category_color: cat.color,
          is_archived: false,
          is_saved: false,
          allocated_amount: "0.00",
        });
      }
    }

    setOverallLimit(String(monthlyBudget?.overall_limit ?? "0.00"));
    setRows(initialRows);
    setSelectedAddCatId("");
  }, [isOpen, monthlyBudget, categories, preselectedCategoryId]);

  const availableCategoriesToAdd = useMemo(() => {
    const usedIds = new Set(rows.map((r) => r.category_id));
    return categories.filter(
      (c) => c.type === "expense" && !c.is_archived && !usedIds.has(c.id)
    );
  }, [categories, rows]);

  const totalAllocatedPreview = useMemo(() => {
    const validAmounts = rows
      .map((r) => validateNonNegativeDecimalInput(r.allocated_amount, currency))
      .filter((res) => res.valid)
      .map((res) => res.normalized);
    return sumDecimalStrings(validAmounts, currency);
  }, [rows, currency]);

  const overallCheck = useMemo(
    () => validateNonNegativeDecimalInput(overallLimit, currency),
    [overallLimit, currency]
  );

  const allocationsExceedOverall =
    overallCheck.valid &&
    compareDecimalStrings(overallCheck.normalized, "0.00", currency) > 0 &&
    compareDecimalStrings(totalAllocatedPreview, overallCheck.normalized, currency) > 0;

  const handleAddCategoryRow = () => {
    if (!selectedAddCatId) return;
    const cat = categories.find((c) => String(c.id) === String(selectedAddCatId));
    if (!cat) return;
    setRows((prev) => [
      ...prev,
      {
        category_id: cat.id,
        category_name: cat.name,
        category_color: cat.color,
        is_archived: cat.is_archived,
        is_saved: false,
        allocated_amount: "0.00",
      },
    ]);
    setSelectedAddCatId("");
  };

  const handleAmountChange = (catId, value) => {
    setRows((prev) =>
      prev.map((r) => (r.category_id === catId ? { ...r, allocated_amount: value } : r))
    );
  };

  const handleRequestRemove = (row) => {
    if (row.is_saved) {
      setPendingRemoveRow(row);
    } else {
      setRows((prev) => prev.filter((r) => r.category_id !== row.category_id));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");

    const errors = {};
    if (!overallCheck.valid) {
      errors.overall_limit = overallCheck.error;
    }

    const normalizedAllocations = [];
    for (const row of rows) {
      const check = validateNonNegativeDecimalInput(row.allocated_amount, currency);
      if (!check.valid) {
        errors[`cat_${row.category_id}`] = check.error;
      } else {
        normalizedAllocations.push({
          category_id: row.category_id,
          allocated_amount: check.normalized,
        });
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    try {
      await onSubmit({
        overall_limit: overallCheck.normalized,
        currency,
        category_allocations: normalizedAllocations,
      });
    } catch (err) {
      setFormError(err.message || "Unable to save monthly budget.");
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={`Monthly Budget · ${monthLabel}`}
        description={`Set your overall monthly expense limit and category allocations in ${currencyMeta.code} (${currencyMeta.symbol}).`}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <Input
            id="monthly-overall-limit"
            label={`Overall Monthly Expense Limit (${currencyMeta.symbol}) — enter 0.00 for no overall cap`}
            type="text"
            inputMode="decimal"
            value={overallLimit}
            onChange={(e) => setOverallLimit(e.target.value)}
            error={fieldErrors.overall_limit}
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Category Allocations</h3>
              <span className="text-xs text-ink-secondary">
                Total allocated: {formatMoneyDisplay(totalAllocatedPreview, currency)}
              </span>
            </div>

            {allocationsExceedOverall && (
              <p className="rounded-md border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-ink-secondary">
                Category allocations ({formatMoneyDisplay(totalAllocatedPreview, currency)}) exceed
                your overall limit ({formatMoneyDisplay(overallCheck.normalized, currency)}).
              </p>
            )}

            {rows.length === 0 ? (
              <p className="rounded-md border border-border-soft bg-surface-muted/40 px-3.5 py-3 text-xs text-ink-secondary">
                No category allocations added yet. Select an expense category below to set a
                monthly limit.
              </p>
            ) : (
              <ul className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {rows.map((row) => (
                  <li
                    key={row.category_id}
                    className="flex flex-col gap-2 rounded-md border border-border-soft bg-surface-muted/35 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: row.category_color || "#6D8B74" }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium text-ink">
                        {row.category_name}
                      </span>
                      {row.is_archived && <Badge variant="warning">Archived</Badge>}
                    </div>

                    <div className="flex items-start gap-2 sm:w-56">
                      <div className="flex-1">
                        <Input
                          id={`alloc-${row.category_id}`}
                          aria-label={`${row.category_name} allocation`}
                          type="text"
                          inputMode="decimal"
                          value={row.allocated_amount}
                          onChange={(e) =>
                            handleAmountChange(row.category_id, e.target.value)
                          }
                          error={fieldErrors[`cat_${row.category_id}`]}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${row.category_name} allocation`}
                        onClick={() => handleRequestRemove(row)}
                      >
                        <Trash2 className="h-4 w-4 text-danger" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {availableCategoriesToAdd.length > 0 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Select
                    id="add-budget-cat"
                    label="Add Expense Category Allocation"
                    value={selectedAddCatId}
                    onChange={(e) => setSelectedAddCatId(e.target.value)}
                  >
                    <option value="">Select category to add...</option>
                    {availableCategoriesToAdd.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!selectedAddCatId}
                  onClick={handleAddCategoryRow}
                >
                  <Plus className="h-4 w-4" />
                  Add category
                </Button>
              </div>
            )}
          </div>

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
              {submitting ? "Saving..." : "Save monthly budget"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(pendingRemoveRow)}
        onClose={() => setPendingRemoveRow(null)}
        onConfirm={() => {
          setRows((prev) =>
            prev.filter((r) => r.category_id !== pendingRemoveRow.category_id)
          );
          setPendingRemoveRow(null);
        }}
        title="Remove category allocation?"
        confirmLabel="Remove"
        message={
          pendingRemoveRow
            ? `Remove the monthly limit for "${pendingRemoveRow.category_name}"? Historical transactions in this category will remain untouched.`
            : ""
        }
      />
    </>
  );
}
