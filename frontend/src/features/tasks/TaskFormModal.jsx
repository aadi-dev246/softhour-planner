import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { Textarea } from "../../components/ui/Textarea";
import { parseEstimatedDurationInput } from "./taskHelpers";

export function TaskFormModal({
  isOpen,
  onClose,
  onSubmit,
  goals = [],
  submitting = false,
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState("medium");
  const [category, setCategory] = useState("");
  const [goalId, setGoalId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setTitle("");
    setNotes("");
    setPriority("medium");
    setCategory("");
    setGoalId("");
    setDueDate("");
    setDueTime("");
    setEstimatedMinutes("");
    setError("");
  }, [isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Task title is required.");
      return;
    }

    const durationParsed = parseEstimatedDurationInput(estimatedMinutes);
    if (durationParsed.error) {
      setError(durationParsed.error);
      return;
    }

    try {
      await onSubmit({
        title: trimmed,
        notes: notes.trim() || null,
        priority,
        category: category.trim() || null,
        goal_id: goalId ? Number(goalId) : null,
        due_date: dueDate || null,
        due_time: dueTime ? (dueTime.length === 5 ? `${dueTime}:00` : dueTime) : null,
        estimated_minutes: durationParsed.value,
      });
    } catch (err) {
      setError(err.message || "Unable to create task.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="New Task"
      description="Add a clear, manageable item to your list."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        <Input
          id="task-create-title"
          label="Title"
          placeholder="e.g., Prepare project notes"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
        />

        <Textarea
          id="task-create-notes"
          label="Notes (Optional)"
          rows={3}
          placeholder="Any helpful context or steps..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="task-create-priority"
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </Select>

          <Input
            id="task-create-category"
            label="Category (Optional)"
            placeholder="e.g., Work, Home, Personal"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            maxLength={50}
          />

          <Input
            id="task-create-due-date"
            label="Due Date (Optional)"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />

          <Input
            id="task-create-due-time"
            label="Due Time (Optional)"
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
          />
        </div>

        <Input
          id="task-create-estimated-minutes"
          label="Estimated Duration (Minutes, Optional)"
          type="number"
          min={1}
          max={10080}
          step={1}
          placeholder="e.g., 30"
          value={estimatedMinutes}
          onChange={(e) => setEstimatedMinutes(e.target.value)}
        />

        <Select
          id="task-create-goal"
          label="Linked Goal (Optional)"
          value={goalId}
          onChange={(e) => setGoalId(e.target.value)}
        >
          <option value="">No linked goal</option>
          {goals.map((g) => (
            <option key={g.id} value={String(g.id)}>
              {g.title}
            </option>
          ))}
        </Select>

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating..." : "Create Task"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
