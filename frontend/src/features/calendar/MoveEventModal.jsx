import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { addCalendarDays, getDateKeyInZone } from "../../lib/dateUtils";

export function MoveEventModal({
  isOpen,
  event = null,
  userTimezone = "UTC",
  busy = false,
  onConfirm,
  onClose,
}) {
  const [targetDate, setTargetDate] = useState("");
  const [error, setError] = useState("");

  const currentDateKey = event ? getDateKeyInZone(event.start_at, userTimezone) : "";

  useEffect(() => {
    if (!isOpen || !event) return;
    setError("");
    setTargetDate(currentDateKey || "");
  }, [isOpen, event, currentDateKey]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    if (!targetDate || !addCalendarDays(targetDate, 0)) {
      setError("Please select a valid destination date.");
      return;
    }
    if (targetDate === currentDateKey) {
      setError("Please choose a different date than the current date.");
      return;
    }
    onConfirm(targetDate);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Move Event to Date"
      description={
        event
          ? `Reschedule "${event.title}" while preserving its ${
              event.all_day ? "all-day status" : "local time and duration"
            } (${userTimezone}).`
          : undefined
      }
      maxWidthClass="max-w-sm"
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

        <Input
          id="move-event-date"
          label="Destination Date"
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          required
        />

        <div className="flex justify-end gap-2.5 pt-1">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Moving..." : "Move Event"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
