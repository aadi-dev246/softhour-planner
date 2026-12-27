import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Drawer } from "../../components/ui/Drawer";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Textarea } from "../../components/ui/Textarea";
import { formatEstimatedDuration, parseEstimatedDurationInput } from "./taskHelpers";

export function TaskDetailDrawer({
  task,
  isOpen,
  onClose,
  onSave,
  onRequestDelete,
  goals = [],
  saving = false,
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("todo");
  const [priority, setPriority] = useState("medium");
  const [category, setCategory] = useState("");
  const [goalId, setGoalId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!task) return;
    setTitle(task.title || "");
    setNotes(task.notes || "");
    setStatus(task.status || "todo");
    setPriority(task.priority || "medium");
    setCategory(task.category || "");
    setGoalId(task.goal_id ? String(task.goal_id) : "");
    setDueDate(task.due_date || "");
    setDueTime(task.due_time ? task.due_time.slice(0, 5) : "");
    setEstimatedMinutes(
      task.estimated_minutes != null ? String(task.estimated_minutes) : ""
    );
    setError("");
  }, [task]);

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
      await onSave(task.id, {
        title: trimmed,
        notes: notes.trim() || null,
        status,
        priority,
        category: category.trim() || null,
        goal_id: goalId ? Number(goalId) : null,
        due_date: dueDate || null,
        due_time: dueTime ? `${dueTime}:00` : null,
        estimated_minutes: durationParsed.value,
      });
    } catch (err) {
      setError(err.message || "Unable to update task.");
    }
  };

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Task Details">
      {task && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              {error}
            </div>
          )}

          <Input
            id="drawer-task-title"
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
          />

          <Textarea
            id="drawer-task-notes"
            label="Notes"
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              id="drawer-task-status"
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </Select>

            <Select
              id="drawer-task-priority"
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>

            <Input
              id="drawer-task-category"
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              maxLength={50}
            />

            <Input
              id="drawer-task-due-date"
              label="Due Date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />

            <Input
              id="drawer-task-due-time"
              label="Due Time"
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
            />
          </div>

          <Input
            id="drawer-task-estimated-minutes"
            label="Estimated Duration (Minutes, Optional)"
            type="number"
            min={1}
            max={10080}
            step={1}
            placeholder="e.g., 45"
            hint={
              estimatedMinutes && !parseEstimatedDurationInput(estimatedMinutes).error
                ? `Displays as ${formatEstimatedDuration(Number(estimatedMinutes))}`
                : "Leave blank to clear duration."
            }
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
          />

          <Select
            id="drawer-task-goal"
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

          {task.completed_at && (
            <p className="rounded-md bg-surface-muted px-3 py-2 text-xs text-ink-muted">
              Completed at: {new Date(task.completed_at).toLocaleString()}
            </p>
          )}

          <div className="flex items-center justify-between border-t border-border-soft pt-4">
            <Button
              variant="danger"
              size="sm"
              onClick={() => onRequestDelete(task)}
              disabled={saving}
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </Button>

            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </Drawer>
  );
}
