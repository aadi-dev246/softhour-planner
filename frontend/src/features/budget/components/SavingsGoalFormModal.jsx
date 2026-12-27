import { useEffect, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import {
  compareDecimalStrings,
  formatMoneyDisplay,
  getCurrencyConfig,
  validateDecimalInput,
} from "../utils/currency";

const GOAL_ICONS = [
  { value: "piggy-bank", label: "Savings Jar" },
  { value: "sprout", label: "Growing Fund" },
  { value: "shield", label: "Emergency Buffer" },
  { value: "home", label: "Home" },
  { value: "plane", label: "Travel" },
  { value: "graduation-cap", label: "Education" },
];

const COLOR_SWATCHES = [
  "#6D8B74",
  "#7A9BB8",
  "#B08BBB",
  "#D4A373",
  "#5C8374",
  "#C97A63",
];

export function SavingsGoalFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialGoal = null,
  currency = "INR",
  submitting = false,
}) {
  const isEditing = Boolean(initialGoal);
  const activeCurrency = initialGoal?.currency || currency;
  const currencyMeta = getCurrencyConfig(activeCurrency);

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [icon, setIcon] = useState("piggy-bank");
  const [color, setColor] = useState("#6D8B74");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setFieldErrors({});
    setFormError("");
    if (initialGoal) {
      setName(initialGoal.name || "");
      setTargetAmount(String(initialGoal.target_amount || ""));
      setTargetDate(initialGoal.target_date || "");
      setIcon(initialGoal.icon || "piggy-bank");
      setColor(initialGoal.color || "#6D8B74");
    } else {
      setName("");
      setTargetAmount("");
      setTargetDate("");
      setIcon("piggy-bank");
      setColor("#6D8B74");
    }
  }, [isOpen, initialGoal]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");

    const errors = {};
    const cleanedName = name.trim();
    if (!cleanedName) {
      errors.name = "Goal name is required.";
    }

    const amountCheck = validateDecimalInput(targetAmount, activeCurrency);
    if (!amountCheck.valid) {
      errors.target_amount = amountCheck.error;
    } else if (
      isEditing &&
      compareDecimalStrings(
        amountCheck.normalized,
        initialGoal.saved_amount,
        activeCurrency
      ) < 0
    ) {
      errors.target_amount = `Target cannot be lower than already contributed savings (${formatMoneyDisplay(
        initialGoal.saved_amount,
        activeCurrency
      )}).`;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const payload = {
      name: cleanedName,
      target_amount: amountCheck.normalized,
      target_date: targetDate || null,
      icon,
      color,
      ...(!isEditing ? { currency: activeCurrency } : {}),
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setFormError(err.message || "Unable to save savings goal.");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Edit Savings Goal" : "Create Savings Goal"}
      description={`Track progress toward a personal milestone in ${currencyMeta.code} (${currencyMeta.symbol}).`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="goal-name"
          label="Goal Name"
          type="text"
          maxLength={100}
          placeholder="e.g., Rainy Day Fund"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="goal-target"
            label={`Target Amount (${currencyMeta.symbol})`}
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            error={fieldErrors.target_amount}
            required
          />

          <Input
            id="goal-date"
            label="Target Date (optional)"
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </div>

        <Select
          id="goal-icon"
          label="Goal Theme Icon"
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
        >
          {GOAL_ICONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-secondary">Accent color:</span>
          {COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Select goal color ${swatch}`}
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
            {submitting ? "Saving..." : isEditing ? "Save changes" : "Create goal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
