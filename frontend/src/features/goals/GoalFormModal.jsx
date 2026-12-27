import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { Textarea } from "../../components/ui/Textarea";
import {
  GOAL_HORIZONS,
  GOAL_PRIORITIES,
  buildGoalFormInitialState,
  validateAndBuildGoalPayload,
} from "./goalsHelpers";

export function GoalFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialGoal = null,
  submitting = false,
}) {
  const [form, setForm] = useState(() => buildGoalFormInitialState(initialGoal));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setForm(buildGoalFormInitialState(initialGoal));
    setFieldErrors({});
    setFormError("");
  }, [isOpen, initialGoal]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError("");
    const check = validateAndBuildGoalPayload(form);
    if (!check.valid) {
      setFieldErrors(check.errors);
      return;
    }
    setFieldErrors({});

    try {
      await onSubmit(check.payload);
    } catch (err) {
      setFormError(err.message || "Unable to save goal.");
    }
  };

  const isMilestoneMode = form.progress_mode === "milestones";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialGoal ? "Edit Goal" : "Create a Goal"}
      description="Set an intentional direction with milestones or gentle self-paced progress."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {formError}
          </div>
        )}

        <Input
          id="goal-title"
          label="Goal Title"
          placeholder="e.g., Run a half marathon"
          value={form.title}
          onChange={(e) => updateField("title", e.target.value)}
          maxLength={200}
          error={fieldErrors.title}
          required
        />

        <Textarea
          id="goal-description"
          label="Description (Optional)"
          rows={3}
          placeholder="Why this goal matters and what calm progress looks like..."
          value={form.description}
          onChange={(e) => updateField("description", e.target.value)}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="goal-horizon"
            label="Horizon"
            value={form.horizon}
            onChange={(e) => updateField("horizon", e.target.value)}
          >
            {GOAL_HORIZONS.map((h) => (
              <option key={h.value} value={h.value}>
                {h.label}
              </option>
            ))}
          </Select>

          <Select
            id="goal-priority"
            label="Priority"
            value={form.priority}
            onChange={(e) => updateField("priority", e.target.value)}
          >
            {GOAL_PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>

          <Input
            id="goal-category"
            label="Category (Optional)"
            placeholder="e.g., Health, Learning, Creative"
            value={form.category}
            onChange={(e) => updateField("category", e.target.value)}
            maxLength={60}
            error={fieldErrors.category}
          />

          <Select
            id="goal-progress-mode"
            label="Progress Mode"
            value={form.progress_mode}
            onChange={(e) => updateField("progress_mode", e.target.value)}
          >
            <option value="milestones">Milestones (Auto-calculated)</option>
            <option value="manual">Manual Percentage</option>
          </Select>

          <Input
            id="goal-manual-progress"
            label="Manual Progress (%)"
            type="number"
            min={0}
            max={100}
            step={1}
            value={form.manual_progress_pct}
            disabled={isMilestoneMode}
            onChange={(e) => updateField("manual_progress_pct", e.target.value)}
            error={fieldErrors.manual_progress_pct}
            hint={
              isMilestoneMode
                ? "Derived from milestones. Saved manual percentage is preserved."
                : "Set 0–100%. Reaching 100% never auto-completes the goal."
            }
          />

          <Input
            id="goal-cover-url"
            label="Cover Image URL (Optional)"
            type="url"
            placeholder="https://example.com/cover.jpg"
            value={form.cover_image_url}
            onChange={(e) => updateField("cover_image_url", e.target.value)}
            maxLength={500}
            error={fieldErrors.cover_image_url}
          />

          <Input
            id="goal-start-date"
            label="Start Date (Optional)"
            type="date"
            value={form.start_date}
            onChange={(e) => updateField("start_date", e.target.value)}
          />

          <Input
            id="goal-target-date"
            label="Target Date (Optional)"
            type="date"
            value={form.target_date}
            onChange={(e) => updateField("target_date", e.target.value)}
            error={fieldErrors.target_date}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : initialGoal
              ? "Save Changes"
              : "Create Goal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
