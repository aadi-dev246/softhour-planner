import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { Textarea } from "../../components/ui/Textarea";
import {
  buildVisionFormInitialState,
  validateAndBuildVisionItemPayload,
} from "./goalsHelpers";

export function VisionBoardFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialItem = null,
  goals = [],
  submitting = false,
}) {
  const [form, setForm] = useState(() => buildVisionFormInitialState(initialItem));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setForm(buildVisionFormInitialState(initialItem));
    setFieldErrors({});
    setFormError("");
  }, [isOpen, initialItem]);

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
    const check = validateAndBuildVisionItemPayload(form);
    if (!check.valid) {
      setFieldErrors(check.errors);
      return;
    }
    setFieldErrors({});

    try {
      await onSubmit(check.payload);
    } catch (err) {
      setFormError(err.message || "Unable to save vision board card.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialItem ? "Edit Vision Card" : "Add Vision Card"}
      description="Pin an inspiring image, intention, or affirmation to your personal wall."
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
          id="vision-title"
          label="Title"
          placeholder="e.g., Sunlit Reading Corner"
          value={form.title}
          onChange={(e) => updateField("title", e.target.value)}
          maxLength={160}
          error={fieldErrors.title}
          required
        />

        <Textarea
          id="vision-affirmation"
          label="Affirmation or Intention (Optional)"
          rows={3}
          placeholder="A gentle reminder or personal anchor..."
          value={form.affirmation}
          onChange={(e) => updateField("affirmation", e.target.value)}
          maxLength={500}
          error={fieldErrors.affirmation}
        />

        <Input
          id="vision-image-url"
          label="Image URL (Optional)"
          type="url"
          placeholder="https://example.com/inspiration.jpg"
          value={form.image_url}
          onChange={(e) => updateField("image_url", e.target.value)}
          maxLength={500}
          error={fieldErrors.image_url}
          hint="HTTP or HTTPS image links only. Broken links fall back gracefully."
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="vision-theme-group"
            label="Theme Group (Optional)"
            placeholder="e.g., Home, Career, Calm"
            value={form.theme_group}
            onChange={(e) => updateField("theme_group", e.target.value)}
            maxLength={60}
            error={fieldErrors.theme_group}
          />

          <Select
            id="vision-goal-id"
            label="Linked Goal (Optional)"
            value={form.goal_id}
            onChange={(e) => updateField("goal_id", e.target.value)}
          >
            <option value="">No linked goal</option>
            {goals.map((g) => (
              <option key={g.id} value={String(g.id)}>
                {g.title}
              </option>
            ))}
          </Select>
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
              : initialItem
              ? "Save Changes"
              : "Add Card"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
