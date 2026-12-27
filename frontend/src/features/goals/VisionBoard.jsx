import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Skeleton } from "../../components/ui/Skeleton";
import { VisionBoardCard } from "./VisionBoardCard";
import { VISION_BOARD_SORTS, moveItemInList } from "./goalsHelpers";

export function VisionBoard({
  items = [],
  goals = [],
  loading = false,
  error = "",
  busy = false,
  goalFilter = "",
  themeFilter = "",
  sort = "position_asc",
  onGoalFilterChange,
  onThemeFilterChange,
  onSortChange,
  onRetry,
  onOpenCreate,
  onEdit,
  onRequestDelete,
  onReorder,
}) {
  const [dragIndex, setDragIndex] = useState(null);

  const canReorder = sort === "position_asc" && !goalFilter && !themeFilter.trim();

  const handleMove = async (index, delta) => {
    if (!canReorder || busy) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const reordered = moveItemInList(items, index, targetIdx);
    await onReorder(reordered.map((i) => i.id));
  };

  const handleDragStart = (_e, index) => {
    setDragIndex(index);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault();
    if (!canReorder || busy || dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      return;
    }
    const reordered = moveItemInList(items, dragIndex, dropIndex);
    setDragIndex(null);
    await onReorder(reordered.map((i) => i.id));
  };

  const handleDragEnd = () => {
    setDragIndex(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-border-soft bg-surface p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            id="vb-filter-goal"
            label="Filter by Goal"
            value={goalFilter}
            onChange={(e) => onGoalFilterChange(e.target.value)}
          >
            <option value="">All goals</option>
            {goals.map((g) => (
              <option key={g.id} value={String(g.id)}>
                {g.title}
              </option>
            ))}
          </Select>

          <Input
            id="vb-filter-theme"
            label="Theme Group"
            placeholder="Filter by theme..."
            value={themeFilter}
            onChange={(e) => onThemeFilterChange(e.target.value)}
          />

          <Select
            id="vb-sort"
            label="Sort"
            value={sort}
            onChange={(e) => onSortChange(e.target.value)}
          >
            {VISION_BOARD_SORTS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <Button type="button" onClick={onOpenCreate} className="shrink-0">
          <Plus className="h-4 w-4" />
          <span>Add Vision Card</span>
        </Button>
      </div>

      {!canReorder && items.length > 1 && (
        <p className="text-xs text-ink-muted">
          Reordering is available when sorted by Custom Order with no active filters.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <span>{error}</span>
          {onRetry && (
            <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Your Vision Board is open space"
          description="Collect calming imagery, intentions, and personal anchors connected to your goals."
          action={
            <Button type="button" onClick={onOpenCreate}>
              <Plus className="h-4 w-4" />
              <span>Add First Card</span>
            </Button>
          }
        />
      ) : (
        <div className="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3">
          {items.map((item, idx) => (
            <VisionBoardCard
              key={item.id}
              item={item}
              index={idx}
              total={items.length}
              busy={busy}
              canReorder={canReorder}
              isDragging={dragIndex === idx}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
              onMove={handleMove}
              onEdit={onEdit}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
