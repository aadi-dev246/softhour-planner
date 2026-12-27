import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { Textarea } from "../../components/ui/Textarea";
import {
  RECURRENCE_FREQUENCY_OPTIONS,
  RECURRENCE_UNIT_LABELS,
  WEEKDAY_OPTIONS,
  buildEventFormInitialState,
  validateAndBuildEventPayload,
} from "./calendarHelpers";

const COLOR_OPTIONS = [
  { value: "sage", label: "Sage" },
  { value: "amber", label: "Warm Amber" },
  { value: "water", label: "Misty Pond" },
  { value: "plum", label: "Soft Plum" },
];

export function EventModal({
  isOpen,
  onClose,
  onSubmit,
  initialEvent = null,
  prefillDraft = null,
  editScope = null,
  occurrenceDate = null,
  defaultDateKey,
  userTimezone = "UTC",
  submitting = false,
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [startDateTime, setStartDateTime] = useState("");
  const [endDateTime, setEndDateTime] = useState("");
  const [startDateOnly, setStartDateOnly] = useState("");
  const [endDateOnly, setEndDateOnly] = useState("");
  const [colorTag, setColorTag] = useState("sage");
  const [category, setCategory] = useState("");
  const [recurrenceFrequency, setRecurrenceFrequency] = useState("none");
  const [recurrenceInterval, setRecurrenceInterval] = useState("1");
  const [recurrenceDaysOfWeek, setRecurrenceDaysOfWeek] = useState([]);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");
  const [recurrenceCount, setRecurrenceCount] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    const init = buildEventFormInitialState({
      initialEvent: initialEvent || prefillDraft,
      defaultDateKey: defaultDateKey || "2026-12-24",
      userTimezone,
    });
    setTitle(init.title);
    setDescription(init.description);
    setAllDay(init.allDay);
    setStartDateTime(init.startDateTime);
    setEndDateTime(init.endDateTime);
    setStartDateOnly(init.startDateOnly);
    setEndDateOnly(init.endDateOnly);
    setColorTag(init.colorTag);
    setCategory(init.category);
    setRecurrenceFrequency(init.recurrenceFrequency);
    setRecurrenceInterval(init.recurrenceInterval);
    setRecurrenceDaysOfWeek(init.recurrenceDaysOfWeek);
    setRecurrenceEndDate(init.recurrenceEndDate);
    setRecurrenceCount(init.recurrenceCount);
  }, [isOpen, initialEvent, prefillDraft, defaultDateKey, userTimezone]);

  const handleFrequencyChange = (nextFreq) => {
    setRecurrenceFrequency(nextFreq);
    if (nextFreq === "none") {
      setRecurrenceInterval("1");
      setRecurrenceDaysOfWeek([]);
      setRecurrenceEndDate("");
      setRecurrenceCount("");
    } else if (nextFreq !== "weekly") {
      setRecurrenceDaysOfWeek([]);
    }
  };

  const toggleWeekday = (dayVal) => {
    setRecurrenceDaysOfWeek((prev) =>
      prev.includes(dayVal)
        ? prev.filter((d) => d !== dayVal)
        : [...prev, dayVal].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const { error: validationError, payload } = validateAndBuildEventPayload(
      {
        title,
        description,
        allDay,
        startDateTime,
        endDateTime,
        startDateOnly,
        endDateOnly,
        colorTag,
        category,
        recurrenceFrequency,
        recurrenceInterval,
        recurrenceDaysOfWeek,
        recurrenceEndDate,
        recurrenceCount,
      },
      { editScope, occurrenceDate }
    );

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err.message || "Unable to save calendar event.");
    }
  };

  const isSingleOccurrenceEdit = editScope === "this_occurrence";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isSingleOccurrenceEdit
          ? "Edit Occurrence"
          : initialEvent
            ? "Edit Event"
            : "New Calendar Event"
      }
      description={`Times are interpreted in your ${userTimezone} timezone.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {error}
          </div>
        )}

        {isSingleOccurrenceEdit && (
          <div className="rounded-md border border-border-soft bg-surface-muted/60 px-3 py-2 text-xs text-ink-secondary">
            Editing occurrence for <span className="font-medium text-ink">{occurrenceDate}</span>.
            Recurrence rules apply only when editing the entire series.
          </div>
        )}

        <Input
          id="event-title"
          label="Event Title"
          placeholder="e.g., Quiet Focus Block"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
        />

        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
            className="h-4 w-4 accent-accent"
          />
          <span>All-day event</span>
        </label>

        {allDay ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="event-start-date"
              label="Start Date"
              type="date"
              value={startDateOnly}
              onChange={(e) => setStartDateOnly(e.target.value)}
              required
            />
            <Input
              id="event-end-date"
              label="End Date"
              type="date"
              value={endDateOnly}
              onChange={(e) => setEndDateOnly(e.target.value)}
              required
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="event-start-dt"
              label="Start"
              type="datetime-local"
              value={startDateTime}
              onChange={(e) => setStartDateTime(e.target.value)}
              required
            />
            <Input
              id="event-end-dt"
              label="End"
              type="datetime-local"
              value={endDateTime}
              onChange={(e) => setEndDateTime(e.target.value)}
              required
            />
          </div>
        )}

        {!isSingleOccurrenceEdit && (
          <div className="space-y-3 rounded-md border border-border-soft bg-surface-muted/40 p-3">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                id="event-recurrence-frequency"
                label="Repeat"
                value={recurrenceFrequency}
                onChange={(e) => handleFrequencyChange(e.target.value)}
              >
                {RECURRENCE_FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>

              {recurrenceFrequency !== "none" && (
                <div>
                  <Input
                    id="event-recurrence-interval"
                    label={`Repeat every (${RECURRENCE_UNIT_LABELS[recurrenceFrequency]})`}
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    value={recurrenceInterval}
                    onChange={(e) => setRecurrenceInterval(e.target.value)}
                    required
                  />
                </div>
              )}
            </div>

            {recurrenceFrequency === "weekly" && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-ink-secondary">
                  Repeat on weekdays
                </span>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Repeat on weekdays">
                  {WEEKDAY_OPTIONS.map((day) => {
                    const active = recurrenceDaysOfWeek.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        aria-pressed={active}
                        aria-label={day.fullLabel}
                        onClick={() => toggleWeekday(day.value)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? "border-accent bg-accent text-white"
                            : "border-border-soft bg-surface text-ink hover:bg-surface-muted"
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-ink-muted">
                  If no weekdays are selected, the event repeats on the start date&apos;s weekday.
                </p>
              </div>
            )}

            {recurrenceFrequency !== "none" && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    id="event-recurrence-end-date"
                    label="End Date (Optional)"
                    type="date"
                    value={recurrenceEndDate}
                    onChange={(e) => setRecurrenceEndDate(e.target.value)}
                  />
                  <Input
                    id="event-recurrence-count"
                    label="Occurrences (Optional)"
                    type="number"
                    min={1}
                    max={1000}
                    step={1}
                    placeholder="e.g., 10"
                    value={recurrenceCount}
                    onChange={(e) => setRecurrenceCount(e.target.value)}
                  />
                </div>
                <p className="text-[11px] text-ink-muted">
                  Leave both empty for an ongoing series. If both are set, whichever limit is
                  reached first stops the series.
                </p>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="event-color"
            label="Color Tag"
            value={colorTag}
            onChange={(e) => setColorTag(e.target.value)}
          >
            {COLOR_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Input
            id="event-category"
            label="Category (Optional)"
            placeholder="e.g., Work, Personal, Break"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            maxLength={50}
          />
        </div>

        <Textarea
          id="event-description"
          label="Description (Optional)"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Saving..." : initialEvent ? "Save Changes" : "Create Event"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
