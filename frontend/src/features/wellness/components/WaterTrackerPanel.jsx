import { useCallback, useEffect, useState } from "react";
import { Droplets, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useToast } from "../../../context/ToastContext";
import { formatTimeInZone } from "../../../lib/dateUtils";
import { wellnessApi } from "../api/wellnessApi";
import { computeWaterGoalProgress, validateWaterAmount } from "../utils/wellnessHelpers";

export function WaterTrackerPanel({
  selectedDate,
  onDateChange,
  userTimezone = "UTC",
  timeFormat = "12h",
  onDataChanged,
}) {
  const { addToast } = useToast();
  const [waterData, setWaterData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [customAmount, setCustomAmount] = useState("");
  const [customNote, setCustomNote] = useState("");
  const [customError, setCustomError] = useState("");

  const [editingEntry, setEditingEntry] = useState(null);
  const [editAmount, setEditAmount] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingEntry, setDeletingEntry] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadWater = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await wellnessApi.getWater(selectedDate);
      setWaterData(data);
    } catch (err) {
      setError(err.message || "Unable to load water intake.");
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadWater();
  }, [loadWater]);

  const handleQuickAdd = async (amountMl) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await wellnessApi.addWater({ amount_ml: amountMl, date: selectedDate });
      addToast({ title: `+${amountMl} ml logged`, tone: "sage" });
      await loadWater();
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Unable to add water entry.");
    } finally {
      setBusy(false);
    }
  };

  const handleCustomAdd = async (e) => {
    e.preventDefault();
    setCustomError("");
    const errMsg = validateWaterAmount(customAmount);
    if (errMsg) {
      setCustomError(errMsg);
      return;
    }

    setBusy(true);
    try {
      const amt = Number(customAmount);
      await wellnessApi.addWater({
        amount_ml: amt,
        date: selectedDate,
        note: customNote.trim() || null,
      });
      setCustomAmount("");
      setCustomNote("");
      addToast({ title: `+${amt} ml logged`, tone: "sage" });
      await loadWater();
      onDataChanged?.();
    } catch (err) {
      setCustomError(err.message || "Unable to log water entry.");
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (entry) => {
    setEditingEntry(entry);
    setEditAmount(String(entry.amount_ml));
    setEditNote(entry.note || "");
    setEditError("");
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setEditError("");
    const errMsg = validateWaterAmount(editAmount);
    if (errMsg) {
      setEditError(errMsg);
      return;
    }

    setSavingEdit(true);
    try {
      await wellnessApi.updateWater(editingEntry.id, {
        amount_ml: Number(editAmount),
        note: editNote.trim() || null,
      });
      setEditingEntry(null);
      addToast({ title: "Water entry updated", tone: "success" });
      await loadWater();
      onDataChanged?.();
    } catch (err) {
      setEditError(err.message || "Unable to update entry.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingEntry) return;
    setDeletingBusy(true);
    try {
      await wellnessApi.deleteWater(deletingEntry.id);
      setDeletingEntry(null);
      addToast({ title: "Water entry removed", tone: "neutral" });
      await loadWater();
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Unable to delete entry.");
    } finally {
      setDeletingBusy(false);
    }
  };

  const totalMl = waterData?.total_ml ?? 0;
  const goalMl = waterData?.daily_goal_ml ?? 2000;
  const pct = computeWaterGoalProgress(totalMl, goalMl);

  return (
    <div className="space-y-5">
      <Card className="space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-water/15 text-water">
              <Droplets className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Water Intake Tracker
              </h2>
              <p className="text-xs text-ink-muted">
                Daily goal: {goalMl} ml (configured in Settings)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <input
              type="date"
              aria-label="Select water log date"
              value={selectedDate}
              onChange={(e) => e.target.value && onDateChange(e.target.value)}
              className="rounded-md border border-border-soft bg-surface-muted px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
            <Badge variant="water">{pct}%</Badge>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-3xl font-semibold text-ink">
              {totalMl} ml
            </span>
            <span className="text-xs text-ink-muted">
              {Math.max(0, goalMl - totalMl)} ml remaining
            </span>
          </div>
          <ProgressBar
            value={totalMl}
            max={goalMl}
            tone="water"
            ariaLabel="Daily water intake progress"
          />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button size="sm" disabled={busy} onClick={() => handleQuickAdd(250)}>
            <Plus className="h-4 w-4" />
            <span>+250 ml</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => handleQuickAdd(500)}
          >
            <Plus className="h-4 w-4" />
            <span>+500 ml</span>
          </Button>
        </div>

        <form onSubmit={handleCustomAdd} className="grid grid-cols-1 gap-3 border-t border-border-soft pt-4 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-4">
            <Input
              id="custom-water-ml"
              label="Custom Amount (ml)"
              type="number"
              min={50}
              max={5000}
              placeholder="e.g., 350"
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              error={customError}
            />
          </div>
          <div className="sm:col-span-5">
            <Input
              id="custom-water-note"
              label="Note (Optional)"
              placeholder="e.g., Herbal tea, morning bottle"
              maxLength={200}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" variant="secondary" disabled={busy} className="w-full">
              Add Entry
            </Button>
          </div>
        </form>
      </Card>

      {/* Entry History */}
      <Card className="space-y-4">
        <h3 className="font-display text-base font-semibold text-ink">
          Entries for {selectedDate}
        </h3>

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : !waterData?.entries?.length ? (
          <EmptyState
            icon={Droplets}
            title="No water logged for this date"
            description="Use +250 ml, +500 ml, or a custom amount above to record your hydration."
          />
        ) : (
          <div className="space-y-2">
            {waterData.entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-md border border-border-soft bg-surface-muted/40 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {entry.amount_ml} ml
                    {entry.note && (
                      <span className="ml-2 text-xs font-normal text-ink-secondary">
                        · {entry.note}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {formatTimeInZone(entry.logged_at, userTimezone, timeFormat)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(entry)}
                    aria-label={`Edit ${entry.amount_ml} ml entry`}
                    className="rounded-sm p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingEntry(entry)}
                    aria-label={`Delete ${entry.amount_ml} ml entry`}
                    className="rounded-sm p-1.5 text-ink-muted hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        title="Edit Water Entry"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            id="edit-water-ml"
            label="Amount (ml)"
            type="number"
            min={50}
            max={5000}
            value={editAmount}
            onChange={(e) => setEditAmount(e.target.value)}
            error={editError}
            required
          />
          <Input
            id="edit-water-note"
            label="Note"
            maxLength={200}
            value={editNote}
            onChange={(e) => setEditNote(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setEditingEntry(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={savingEdit}>
              {savingEdit ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleDelete}
        title="Delete Water Entry"
        message={`Remove the ${deletingEntry?.amount_ml} ml entry?`}
        loading={deletingBusy}
      />
    </div>
  );
}
