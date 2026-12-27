import { useState } from "react";
import { ArrowDown, ArrowUp, Calendar, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Checkbox } from "../../components/ui/Checkbox";
import { Input } from "../../components/ui/Input";
import { moveItemInList, validateAndBuildMilestonePayload } from "./goalsHelpers";

export function MilestoneList({
  milestones = [],
  busy = false,
  onCreateMilestone,
  onUpdateMilestone,
  onReorderMilestones,
  onRequestDeleteMilestone,
}) {
  const [newTitle, setNewTitle] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (creating || busy) return;
    setCreateError("");
    const check = validateAndBuildMilestonePayload({
      title: newTitle,
      due_date: newDueDate,
    });
    if (!check.valid) {
      setCreateError(check.error);
      return;
    }

    setCreating(true);
    try {
      await onCreateMilestone(check.payload);
      setNewTitle("");
      setNewDueDate("");
    } catch (err) {
      setCreateError(err.message || "Unable to add milestone.");
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (ms) => {
    setEditingId(ms.id);
    setEditTitle(ms.title || "");
    setEditDueDate(ms.due_date || "");
    setEditError("");
  };

  const handleSaveEdit = async (ms) => {
    if (savingEdit || busy) return;
    setEditError("");
    const check = validateAndBuildMilestonePayload({
      title: editTitle,
      due_date: editDueDate,
    });
    if (!check.valid) {
      setEditError(check.error);
      return;
    }
    setSavingEdit(true);
    try {
      await onUpdateMilestone(ms.id, check.payload);
      setEditingId(null);
    } catch (err) {
      setEditError(err.message || "Unable to update milestone.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleMove = async (index, delta) => {
    if (busy) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= milestones.length) return;
    const reordered = moveItemInList(milestones, index, targetIdx);
    await onReorderMilestones(reordered.map((m) => m.id));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink">
          Milestones ({milestones.filter((m) => m.is_completed).length}/{milestones.length})
        </h3>
        <span className="text-[11px] text-ink-muted">0 GP · Progress checklist</span>
      </div>

      <form onSubmit={handleAdd} className="space-y-2 rounded-md border border-border-soft bg-surface-muted/40 p-3">
        {createError && (
          <p role="alert" className="text-xs text-danger">
            {createError}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="new-milestone-title"
            aria-label="New milestone title"
            placeholder="Add a concrete milestone step..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={200}
            className="flex-1"
          />
          <Input
            id="new-milestone-due-date"
            aria-label="New milestone due date"
            type="date"
            value={newDueDate}
            onChange={(e) => setNewDueDate(e.target.value)}
            className="sm:w-36"
          />
          <Button type="submit" size="sm" disabled={creating || busy} className="shrink-0">
            <Plus className="h-4 w-4" />
            <span>{creating ? "Adding..." : "Add"}</span>
          </Button>
        </div>
      </form>

      {milestones.length === 0 ? (
        <p className="rounded-md bg-surface-muted/40 px-3 py-4 text-center text-xs text-ink-muted">
          No milestones yet. Add steps above to break this goal into calm chunks.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="Goal milestones">
          {milestones.map((ms, idx) => {
            const isEditing = editingId === ms.id;
            return (
              <li
                key={ms.id}
                className="rounded-md border border-border-soft bg-surface px-3 py-2.5"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    {editError && (
                      <p role="alert" className="text-xs text-danger">
                        {editError}
                      </p>
                    )}
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        aria-label="Edit milestone title"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        maxLength={200}
                        className="flex-1"
                      />
                      <Input
                        aria-label="Edit milestone due date"
                        type="date"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        className="sm:w-36"
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                        disabled={savingEdit}
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleSaveEdit(ms)}
                        disabled={savingEdit}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{savingEdit ? "Saving..." : "Save"}</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <Checkbox
                        checked={ms.is_completed}
                        disabled={busy}
                        onChange={() =>
                          !busy &&
                          onUpdateMilestone(ms.id, { is_completed: !ms.is_completed })
                        }
                        ariaLabel={`${ms.is_completed ? "Reopen" : "Complete"} milestone ${ms.title}`}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium ${
                            ms.is_completed ? "text-ink-muted line-through" : "text-ink"
                          }`}
                        >
                          {ms.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                          {ms.due_date && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              Due {ms.due_date}
                            </span>
                          )}
                          {ms.completed_at && (
                            <span>
                              · Completed {new Date(ms.completed_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label={`Move ${ms.title} up`}
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy || idx === milestones.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label={`Move ${ms.title} down`}
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => startEdit(ms)}
                        aria-label={`Edit milestone ${ms.title}`}
                        title="Edit milestone"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => onRequestDeleteMilestone(ms)}
                        aria-label={`Delete milestone ${ms.title}`}
                        title="Delete milestone"
                        className="text-ink-muted hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
