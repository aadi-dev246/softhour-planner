import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { Textarea } from "../../components/ui/Textarea";

const WEEKDAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
];

const ICON_OPTIONS = [
  { value: "leaf", label: "Leaf" },
  { value: "sprout", label: "Sprout" },
  { value: "sun", label: "Sun" },
  { value: "droplets", label: "Water" },
  { value: "book", label: "Book" },
  { value: "heart", label: "Heart" },
];

const COLOR_OPTIONS = [
  { value: "sage", label: "Sage" },
  { value: "amber", label: "Warm Amber" },
  { value: "water", label: "Misty Pond" },
  { value: "plum", label: "Soft Plum" },
];

export function HabitFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialHabit = null,
  goals = [],
  submitting = false,
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [frequencyType, setFrequencyType] = useState("daily");
  const [customDays, setCustomDays] = useState([1, 3, 5]);
  const [targetPerDay, setTargetPerDay] = useState(1);
  const [icon, setIcon] = useState("leaf");
  const [color, setColor] = useState("sage");
  const [goalId, setGoalId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    if (initialHabit) {
      setTitle(initialHabit.title || "");
      setDescription(initialHabit.description || "");
      setFrequencyType(initialHabit.frequency_type || "daily");
      setCustomDays(
        initialHabit.custom_days?.length ? initialHabit.custom_days : [1, 3, 5]
      );
      setTargetPerDay(initialHabit.target_per_day ?? 1);
      setIcon(initialHabit.icon || "leaf");
      setColor(initialHabit.color || "sage");
      setGoalId(initialHabit.goal_id ? String(initialHabit.goal_id) : "");
    } else {
      setTitle("");
      setDescription("");
      setFrequencyType("daily");
      setCustomDays([1, 3, 5]);
      setTargetPerDay(1);
      setIcon("leaf");
      setColor("sage");
      setGoalId("");
    }
  }, [isOpen, initialHabit]);

  const toggleDay = (dayVal) => {
    setCustomDays((prev) =>
      prev.includes(dayVal)
        ? prev.filter((d) => d !== dayVal)
        : [...prev, dayVal].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Habit title is required.");
      return;
    }
    if (frequencyType === "custom" && customDays.length === 0) {
      setError("Please select at least one day for a custom schedule.");
      return;
    }
    const targetNum = Number(targetPerDay);
    if (!Number.isInteger(targetNum) || targetNum < 1 || targetNum > 20) {
      setError("Target per day must be between 1 and 20.");
      return;
    }

    try {
      await onSubmit({
        title: trimmed,
        description: description.trim() || null,
        frequency_type: frequencyType,
        custom_days: frequencyType === "custom" ? customDays : null,
        target_per_day: targetNum,
        icon,
        color,
        goal_id: goalId ? Number(goalId) : null,
      });
    } catch (err) {
      setError(err.message || "Unable to save habit.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialHabit ? "Edit Habit" : "Plant a New Habit"}
      description="Build sustainable rituals at a calm, non-punitive pace."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        <Input
          id="habit-title"
          label="Habit Title"
          placeholder="e.g., Morning sunlight walk"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
        />

        <Textarea
          id="habit-description"
          label="Intention / Notes (Optional)"
          placeholder="Why does this habit matter to you?"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="habit-frequency"
            label="Frequency"
            value={frequencyType}
            onChange={(e) => setFrequencyType(e.target.value)}
          >
            <option value="daily">Daily</option>
            <option value="weekdays">Weekdays</option>
            <option value="weekends">Weekends</option>
            <option value="custom">Custom Days</option>
          </Select>

          <Input
            id="habit-target"
            label="Target per Day"
            type="number"
            min={1}
            max={20}
            value={targetPerDay}
            onChange={(e) => setTargetPerDay(e.target.value)}
          />
        </div>

        {frequencyType === "custom" && (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink-secondary">
              Select Days
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = customDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    aria-pressed={active}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "border-accent bg-accent text-white"
                        : "border-border-soft bg-surface-muted text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="habit-icon"
            label="Botanical Icon"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
          >
            {ICON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            id="habit-color"
            label="Color Accent"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          >
            {COLOR_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <Select
          id="habit-goal"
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
            {submitting ? "Saving..." : initialHabit ? "Save Changes" : "Create Habit"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
