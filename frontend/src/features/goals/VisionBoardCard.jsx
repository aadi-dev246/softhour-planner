import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  ImageOff,
  Link2,
  Pencil,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";

export function VisionBoardCard({
  item,
  index,
  total,
  busy = false,
  canReorder = true,
  isDragging = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMove,
  onEdit,
  onRequestDelete,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [item.id, item.image_url]);

  const showImage = Boolean(item.image_url) && !imgFailed;

  return (
    <div
      className="break-inside-avoid"
      draggable={canReorder && !busy}
      onDragStart={canReorder ? (e) => onDragStart?.(e, index) : undefined}
      onDragOver={canReorder ? (e) => onDragOver?.(e, index) : undefined}
      onDrop={canReorder ? (e) => onDrop?.(e, index) : undefined}
      onDragEnd={canReorder ? onDragEnd : undefined}
    >
      <Card
        className={`overflow-hidden transition-opacity ${
          isDragging ? "opacity-60 ring-2 ring-accent/50" : ""
        }`}
      >
        {showImage ? (
          <div className="-mx-5 -mt-5 mb-3 overflow-hidden border-b border-border-soft bg-surface-muted">
            <img
              src={item.image_url}
              alt={item.title}
              className="max-h-64 w-full object-cover"
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          </div>
        ) : (
          <div className="-mx-5 -mt-5 mb-3 flex h-24 items-center justify-center border-b border-border-soft bg-gradient-to-br from-accent-secondary/60 via-surface-muted to-surface">
            {item.image_url && imgFailed ? (
              <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                <ImageOff className="h-4 w-4" />
                <span>Image unavailable</span>
              </div>
            ) : (
              <Sparkles className="h-6 w-6 text-accent/70" strokeWidth={1.5} />
            )}
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.theme_group && <Badge variant="sage">{item.theme_group}</Badge>}
            {item.goal_title && (
              <Badge variant="neutral" className="inline-flex items-center gap-1">
                <Link2 className="h-3 w-3" />
                <span className="max-w-[160px] truncate">{item.goal_title}</span>
              </Badge>
            )}
          </div>

          <h3 className="font-display text-base font-semibold leading-snug text-ink">
            {item.title}
          </h3>

          {item.affirmation && (
            <p className="text-xs italic leading-relaxed text-ink-secondary">
              &ldquo;{item.affirmation}&rdquo;
            </p>
          )}

          <div className="flex items-center justify-between gap-1 border-t border-border-soft pt-2.5">
            <div className="flex items-center gap-0.5">
              {canReorder && (
                <>
                  <span
                    className="hidden cursor-grab p-1 text-ink-muted sm:inline-flex"
                    aria-hidden="true"
                    title="Drag to reorder"
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy || index === 0}
                    onClick={() => onMove?.(index, -1)}
                    aria-label={`Move ${item.title} earlier`}
                    title="Move earlier"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy || index === total - 1}
                    onClick={() => onMove?.(index, 1)}
                    aria-label={`Move ${item.title} later`}
                    title="Move later"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
            </div>

            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => onEdit(item)}
                aria-label={`Edit ${item.title}`}
                title="Edit card"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => onRequestDelete(item)}
                aria-label={`Delete ${item.title}`}
                title="Delete card"
                className="text-ink-muted hover:bg-danger/10 hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
