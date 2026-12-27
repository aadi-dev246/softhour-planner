import { useState } from "react";
import { Lock, MapPin, SlidersHorizontal, Sparkles } from "lucide-react";
import { GardenItemIcon } from "../../assets/illustrations/GardenItemArtwork";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { Select } from "../../components/ui/Select";
import {
  ITEM_SEASON_LABELS,
  PERMITTED_SLOTS,
  buildSlotOccupancyMap,
  describePlacementOutcome,
  filterGardenItems,
} from "./gardenHelpers";

export function GardenShop({
  items = [],
  busyItemId = null,
  selectedItemId = null,
  onTogglePlacement,
  onSelectForScene,
}) {
  const [selectedSlots, setSelectedSlots] = useState({});
  const [ownershipFilter, setOwnershipFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [seasonFilter, setSeasonFilter] = useState("all");

  const getSlot = (item) =>
    selectedSlots[item.id] || item.slot_position || "left-1";

  const occupancyMap = buildSlotOccupancyMap(items);
  const filteredItems = filterGardenItems(items, {
    ownership: ownershipFilter,
    category: categoryFilter,
    season: seasonFilter,
  });

  const resetFilters = () => {
    setOwnershipFilter("all");
    setCategoryFilter("all");
    setSeasonFilter("all");
  };

  return (
    <div className="space-y-4">
      <Card padding="compact" className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            id="garden-filter-ownership"
            label="Ownership"
            value={ownershipFilter}
            onChange={(e) => setOwnershipFilter(e.target.value)}
          >
            <option value="all">All items ({items.length})</option>
            <option value="unlocked">
              Owned ({items.filter((i) => i.is_unlocked).length})
            </option>
            <option value="locked">
              Locked ({items.filter((i) => !i.is_unlocked).length})
            </option>
          </Select>

          <Select
            id="garden-filter-category"
            label="Category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">All categories</option>
            <option value="flower">Flowers</option>
            <option value="decoration">Decorations</option>
            <option value="seed">Seeds</option>
          </Select>

          <Select
            id="garden-filter-season"
            label="Season"
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value)}
          >
            <option value="all">All seasons</option>
            <option value="spring">Spring</option>
            <option value="summer">Summer</option>
            <option value="autumn">Autumn</option>
            <option value="winter">Winter</option>
          </Select>
        </div>

        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>
            Showing {filteredItems.length} of {items.length} catalog items
          </span>
          {(ownershipFilter !== "all" ||
            categoryFilter !== "all" ||
            seasonFilter !== "all") && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-accent hover:text-accent-hover"
            >
              Reset filters
            </button>
          )}
        </div>
      </Card>

      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No items match those filters"
          description="Try clearing a filter to browse all 13 seasonal and all-season garden items."
          action={
            <Button type="button" size="sm" variant="secondary" onClick={resetFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const busy = busyItemId === item.id;
            const chosenSlot = getSlot(item);
            const outcome = describePlacementOutcome(item, chosenSlot, items);
            const isSceneSelected = selectedItemId === item.id;

            return (
              <Card
                key={item.id}
                padding="compact"
                className={`flex flex-col justify-between gap-3 ${
                  isSceneSelected ? "ring-2 ring-accent/60" : ""
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-border-soft bg-surface-muted/60">
                        <GardenItemIcon assetKey={item.asset_key} className="h-9 w-9" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-semibold text-ink">
                          {item.name}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-xs capitalize text-ink-muted">
                            {item.category}
                          </span>
                          <Badge variant="neutral">
                            {ITEM_SEASON_LABELS[item.season] || item.season}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    {item.is_unlocked ? (
                      <Badge variant={item.is_placed ? "success" : "sage"}>
                        {item.is_placed ? "Placed" : "Owned"}
                      </Badge>
                    ) : (
                      <Badge variant="neutral">
                        <Lock className="h-3 w-3" />
                        {item.unlock_points} GP
                      </Badge>
                    )}
                  </div>

                  {item.description && (
                    <p className="text-xs text-ink-secondary">{item.description}</p>
                  )}
                </div>

                {item.is_unlocked ? (
                  <div className="space-y-2 border-t border-border-soft pt-3">
                    <Select
                      aria-label={`Placement slot for ${item.name}`}
                      value={chosenSlot}
                      disabled={busy}
                      onChange={(e) =>
                        setSelectedSlots((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                    >
                      {PERMITTED_SLOTS.map((slot) => {
                        const occupant = occupancyMap[slot.value];
                        const suffix =
                          occupant && occupant.id !== item.id
                            ? ` (Occupied: ${occupant.name})`
                            : occupant && occupant.id === item.id
                            ? " (Current)"
                            : "";
                        return (
                          <option key={slot.value} value={slot.value}>
                            {slot.label}
                            {suffix}
                          </option>
                        );
                      })}
                    </Select>

                    <p className="text-[11px] text-ink-muted">{outcome.message}</p>

                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant={item.is_placed ? "secondary" : "primary"}
                        size="sm"
                        disabled={busy || outcome.action === "current"}
                        onClick={() =>
                          onTogglePlacement(item.id, {
                            is_placed: true,
                            slot_position: chosenSlot,
                          })
                        }
                        className="flex-1"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {busy
                            ? "Saving..."
                            : outcome.action === "swap"
                            ? "Swap"
                            : outcome.action === "replace"
                            ? "Replace"
                            : item.is_placed
                            ? "Move"
                            : "Place"}
                        </span>
                      </Button>

                      {onSelectForScene && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => onSelectForScene(item)}
                          aria-label={`Place ${item.name} on visual scene`}
                          title="Customize on scene"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </Button>
                      )}

                      {item.is_placed && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            onTogglePlacement(item.id, {
                              is_placed: false,
                              slot_position: null,
                            })
                          }
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 border-t border-border-soft pt-2.5 text-xs text-ink-muted">
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    <span>Unlocks automatically at {item.unlock_points} GP</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
