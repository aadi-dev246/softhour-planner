import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";

const MODE_COPY = {
  edit: {
    title: "Edit Recurring Event",
    prompt: "Choose whether to update only this occurrence or the entire recurring series.",
  },
  delete: {
    title: "Delete Recurring Event",
    prompt: "Choose whether to remove only this occurrence or delete the entire recurring series.",
  },
  move: {
    title: "Move Recurring Event",
    prompt: "Choose whether to move only this occurrence or the entire recurring series.",
  },
};

export function RecurrenceScopeModal({
  isOpen,
  mode = "edit",
  eventTitle = "",
  occurrenceDate = "",
  targetDate = "",
  loading = false,
  error = "",
  onSelectScope,
  onClose,
}) {
  const isDelete = mode === "delete";
  const copy = MODE_COPY[mode] || MODE_COPY.edit;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={copy.title}
      description={
        eventTitle
          ? `"${eventTitle}"${occurrenceDate ? ` (${occurrenceDate})` : ""}${
              targetDate ? ` -> ${targetDate}` : ""
            }`
          : undefined
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {error}
          </div>
        )}

        <p className="text-sm text-ink-secondary">{copy.prompt}</p>

        <div className="flex flex-col gap-2.5">
          <Button
            type="button"
            variant={isDelete ? "secondary" : "primary"}
            onClick={() => onSelectScope("this_occurrence")}
            disabled={loading}
            className="w-full justify-start"
          >
            This occurrence only
          </Button>
          <Button
            type="button"
            variant={isDelete ? "danger" : "secondary"}
            onClick={() => onSelectScope("all_events")}
            disabled={loading}
            className="w-full justify-start"
          >
            Entire series
          </Button>
        </div>

        <div className="flex justify-end pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
