import { useState } from "react";
import { Archive, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import { getEligibleReassignmentTargets } from "../utils/budgetHelpers";

const COLOR_SWATCHES = [
  "#6D8B74",
  "#C97A63",
  "#7A9BB8",
  "#B08BBB",
  "#D4A373",
  "#5C8374",
  "#D16D6A",
  "#8E7AB5",
  "#689F99",
];

export function CategoryManagerModal({
  isOpen,
  onClose,
  categories = [],
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
}) {
  const [activeType, setActiveType] = useState("expense");
  const [editingCat, setEditingCat] = useState(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6D8B74");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deletingCat, setDeletingCat] = useState(null);
  const [reassignId, setReassignId] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const visibleCategories = categories.filter((c) => c.type === activeType);
  const reassignmentTargets = getEligibleReassignmentTargets(categories, deletingCat);

  const resetForm = () => {
    setEditingCat(null);
    setName("");
    setColor("#6D8B74");
    setFormError("");
  };

  const handleStartEdit = (cat) => {
    setEditingCat(cat);
    setName(cat.name);
    setColor(cat.color || "#6D8B74");
    setFormError("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    const cleaned = name.trim();
    if (!cleaned) {
      setFormError("Category name is required.");
      return;
    }

    setSaving(true);
    try {
      if (editingCat) {
        await onUpdateCategory(editingCat.id, { name: cleaned, color });
      } else {
        await onCreateCategory({
          name: cleaned,
          type: activeType,
          color,
          icon: activeType === "income" ? "wallet" : "tag",
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err.message || "Unable to save category.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (cat) => {
    setFormError("");
    try {
      await onUpdateCategory(cat.id, { is_archived: !cat.is_archived });
    } catch (err) {
      setFormError(err.message || "Unable to update category.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCat) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await onDeleteCategory(
        deletingCat.id,
        reassignId ? Number(reassignId) : undefined
      );
      setDeletingCat(null);
      setReassignId("");
    } catch (err) {
      setDeleteError(err.message || "Unable to delete category.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        resetForm();
        setDeletingCat(null);
        onClose();
      }}
      title="Manage Categories"
      description="Organize income and expense categories. Archived or reassigned categories preserve all historical transactions and refunds."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div
          className="inline-flex rounded-md border border-border-soft bg-surface-muted p-1"
          role="tablist"
          aria-label="Category type"
        >
          {[
            { value: "expense", label: "Expense Categories" },
            { value: "income", label: "Income Categories" },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={activeType === tab.value}
              onClick={() => {
                setActiveType(tab.value);
                resetForm();
              }}
              className={`rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors ${
                activeType === tab.value
                  ? "bg-surface text-ink shadow-sm"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Create / Edit form */}
        <form
          onSubmit={handleSave}
          className="space-y-3 rounded-md border border-border-soft bg-surface-muted/40 p-3.5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                id="cat-name-input"
                label={
                  editingCat
                    ? `Edit "${editingCat.name}" (${editingCat.type})`
                    : `New ${activeType} category`
                }
                placeholder="e.g., Subscriptions"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2">
              {editingCat && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={resetForm}
                  disabled={saving}
                >
                  Cancel
                </Button>
              )}
              <Button type="submit" size="sm" disabled={saving}>
                <Plus className="h-4 w-4" />
                {saving ? "Saving..." : editingCat ? "Update" : "Add category"}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-ink-secondary">Color:</span>
            {COLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Select color ${swatch}`}
                aria-pressed={color === swatch}
                onClick={() => setColor(swatch)}
                className={`h-5 w-5 rounded-full transition-transform ${
                  color === swatch
                    ? "scale-110 ring-2 ring-accent ring-offset-2 ring-offset-surface"
                    : "hover:scale-105"
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>

          {formError && (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          )}
        </form>

        {/* Delete / Reassign confirmation inline card */}
        {deletingCat && (
          <div className="space-y-3 rounded-md border border-danger/35 bg-danger/10 p-4">
            <h3 className="text-sm font-semibold text-ink">
              Delete "{deletingCat.name}"?
            </h3>
            <p className="text-xs leading-relaxed text-ink-secondary">
              If transactions or monthly budgets reference this category, select a
              replacement category below so historical records, budget allocations, and
              refund links remain intact.
            </p>
            <Select
              id="cat-reassign-select"
              label="Reassign existing records to (optional if unused)"
              value={reassignId}
              onChange={(e) => setReassignId(e.target.value)}
            >
              <option value="">Delete without reassignment (only if unused)</option>
              {reassignmentTargets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.name}
                </option>
              ))}
            </Select>
            {deleteError && (
              <p role="alert" className="text-xs text-danger">
                {deleteError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={deleting}
                onClick={() => {
                  setDeletingCat(null);
                  setReassignId("");
                  setDeleteError("");
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? "Deleting..." : "Confirm delete"}
              </Button>
            </div>
          </div>
        )}

        {/* Category list */}
        <ul className="max-h-72 divide-y divide-border-soft overflow-y-auto rounded-md border border-border-soft">
          {visibleCategories.map((cat) => (
            <li
              key={cat.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: cat.color || "#6D8B74" }}
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-ink">{cat.name}</span>
                <Badge variant={cat.is_default ? "neutral" : "sage"}>
                  {cat.is_default ? "Default" : "Custom"}
                </Badge>
                {cat.is_archived && <Badge variant="warning">Archived</Badge>}
              </div>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Edit category ${cat.name}`}
                  onClick={() => handleStartEdit(cat)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={
                    cat.is_archived
                      ? `Restore category ${cat.name}`
                      : `Archive category ${cat.name}`
                  }
                  onClick={() => handleToggleArchive(cat)}
                >
                  {cat.is_archived ? (
                    <RotateCcw className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete category ${cat.name}`}
                  onClick={() => {
                    setDeletingCat(cat);
                    setReassignId("");
                    setDeleteError("");
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
