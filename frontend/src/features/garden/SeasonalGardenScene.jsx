import { motion } from "framer-motion";
import { MapPin, Sparkles, SlidersHorizontal, X } from "lucide-react";
import { GardenTreeSvg } from "../../assets/illustrations/GardenTreeSvg";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { useTheme } from "../../context/ThemeContext";
import { LeafParticles } from "./LeafParticles";
import {
  PERMITTED_SLOTS,
  buildSlotOccupancyMap,
  computeStageProgress,
  describePlacementOutcome,
} from "./gardenHelpers";

const SEASON_SCENE_STYLES = {
  meadow: "bg-gradient-to-b from-accent-secondary/25 via-surface to-surface",
  spring: "bg-gradient-to-b from-[#FBE9EE]/55 via-accent-secondary/20 to-surface dark:from-[#3C2935]/70 dark:via-surface dark:to-surface",
  summer: "bg-gradient-to-b from-[#FDF5DC]/65 via-accent-secondary/25 to-surface dark:from-[#2C332B]/70 dark:via-surface dark:to-surface",
  autumn: "bg-gradient-to-b from-[#F8E7D4]/65 via-surface to-surface dark:from-[#3A2A24]/70 dark:via-surface dark:to-surface",
  winter: "bg-gradient-to-b from-[#E8F0F8]/70 via-surface to-surface dark:from-[#262B3D]/75 dark:via-surface dark:to-surface",
};

const AMBIENT_DOTS = {
  spring: [
    { id: 1, left: "14%", top: "18%", color: "bg-[#F4B6C2]" },
    { id: 2, left: "78%", top: "24%", color: "bg-[#FAD2DB]" },
    { id: 3, left: "86%", top: "48%", color: "bg-[#F4B6C2]" },
  ],
  summer: [
    { id: 1, left: "20%", top: "26%", color: "bg-[#FFE066]" },
    { id: 2, left: "72%", top: "22%", color: "bg-[#FFF3B0]" },
    { id: 3, left: "82%", top: "54%", color: "bg-[#FFE066]" },
  ],
  autumn: [
    { id: 1, left: "16%", top: "20%", color: "bg-[#D98245]" },
    { id: 2, left: "76%", top: "30%", color: "bg-[#C96A4B]" },
    { id: 3, left: "24%", top: "56%", color: "bg-[#E0A458]" },
  ],
  winter: [
    { id: 1, left: "18%", top: "18%", color: "bg-[#E2E8F0]" },
    { id: 2, left: "74%", top: "20%", color: "bg-[#CBD5E1]" },
    { id: 3, left: "84%", top: "46%", color: "bg-[#E2E8F0]" },
  ],
};

export function SeasonalGardenScene({
  garden,
  affirmation,
  shaken,
  shakingBusy,
  customizeMode,
  selectedItem,
  selectedSlot,
  busyPlacement = false,
  onToggleCustomizeMode,
  onSelectSlot,
  onConfirmPlacement,
  onClearSelectedItem,
  onShakeTree,
}) {
  const { reducedMotion } = useTheme();
  const seasonTheme = garden.season_theme || "meadow";
  const sceneBg = SEASON_SCENE_STYLES[seasonTheme] || SEASON_SCENE_STYLES.meadow;
  const ambientDots = AMBIENT_DOTS[seasonTheme] || [];
  const occupancyMap = buildSlotOccupancyMap(garden.unlocked_items || []);
  const stageProgress = computeStageProgress(
    garden.total_points,
    garden.next_stage_points
  );
  const outcome = describePlacementOutcome(
    selectedItem,
    selectedSlot,
    garden.catalog_items || []
  );

  return (
    <Card className={`relative overflow-hidden ${sceneBg}`}>
      <LeafParticles active={shaken} />

      {!reducedMotion &&
        ambientDots.map((dot, i) => (
          <motion.span
            key={dot.id}
            aria-hidden="true"
            animate={{ y: [0, 6, 0], opacity: [0.45, 0.9, 0.45] }}
            transition={{
              duration: 3.5 + i * 0.7,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{ left: dot.left, top: dot.top }}
            className={`pointer-events-none absolute h-2 w-2 rounded-full ${dot.color}`}
          />
        ))}

      <div className="relative flex flex-col items-center gap-4 py-3 text-center">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Badge variant="neutral" className="capitalize">
            {seasonTheme} scene
          </Badge>
          <Button
            type="button"
            size="sm"
            variant={customizeMode ? "primary" : "secondary"}
            onClick={onToggleCustomizeMode}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{customizeMode ? "Done Customizing" : "Customize Layout (11 Slots)"}</span>
          </Button>
        </div>

        <GardenTreeSvg
          stage={garden.tree_stage}
          placedItems={garden.unlocked_items}
          shaken={shaken}
          onClick={onShakeTree}
          seasonTheme={seasonTheme}
          customizeMode={customizeMode}
          selectedSlot={selectedSlot}
          onSelectSlot={onSelectSlot}
          occupancyMap={occupancyMap}
        />

        {customizeMode ? (
          <div className="w-full max-w-2xl space-y-3 rounded-lg border border-border-soft bg-surface/90 p-3.5 text-left backdrop-blur-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                {selectedItem ? (
                  <p className="font-medium text-ink">
                    Placing: <span className="text-accent">{selectedItem.name}</span>
                    {selectedItem.is_placed && selectedItem.slot_position
                      ? ` (currently at ${selectedItem.slot_position})`
                      : " (unplaced)"}
                  </p>
                ) : (
                  <p className="text-ink-secondary">
                    Select an unlocked item in Decorations &amp; Seeds below, then choose one of the 11 slots.
                  </p>
                )}
              </div>
              {selectedItem && (
                <button
                  type="button"
                  onClick={onClearSelectedItem}
                  aria-label="Clear selected item"
                  className="rounded-sm p-1 text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
              role="group"
              aria-label="11 Garden placement slots"
            >
              {PERMITTED_SLOTS.map((slot) => {
                const occupant = occupancyMap[slot.value];
                const isSelected = selectedSlot === slot.value;
                return (
                  <button
                    key={slot.value}
                    type="button"
                    onClick={() => onSelectSlot(slot.value)}
                    className={`flex min-h-[40px] flex-col justify-center rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/15 text-ink"
                        : occupant
                        ? "border-warning/40 bg-warning/10 text-ink"
                        : "border-border-soft bg-surface-muted/60 text-ink-secondary hover:text-ink"
                    }`}
                  >
                    <span className="font-medium">{slot.label}</span>
                    <span className="truncate text-[10px] text-ink-muted">
                      {occupant ? occupant.name : "Empty"}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedItem && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-2.5">
                <p className="text-xs text-ink-secondary">{outcome.message}</p>
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    busyPlacement ||
                    !selectedSlot ||
                    outcome.action === "current"
                  }
                  onClick={() => onConfirmPlacement(selectedItem.id, selectedSlot)}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>
                    {busyPlacement
                      ? "Saving..."
                      : outcome.action === "swap"
                      ? "Swap Positions"
                      : outcome.action === "replace"
                      ? "Replace Occupant"
                      : "Place Here"}
                  </span>
                </Button>
              </div>
            )}
          </div>
        ) : (
          <>
            <p className="max-w-md text-sm italic text-ink-secondary">
              &ldquo;{affirmation}&rdquo;
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={onShakeTree}
                disabled={shakingBusy}
              >
                <Sparkles className="h-4 w-4 text-accent" />
                <span>{shakingBusy ? "Swaying..." : "Shake Tree"}</span>
              </Button>
            </div>
          </>
        )}

        <div className="w-full max-w-md space-y-1.5 pt-1">
          <div className="flex justify-between text-xs text-ink-muted">
            <span>
              Stage {garden.tree_stage} ({garden.stage_name})
            </span>
            <span>
              {garden.next_stage_points
                ? `${garden.total_points} / ${garden.next_stage_points} GP to next stage`
                : "Ancient Canopy Reached"}
            </span>
          </div>
          <ProgressBar
            value={stageProgress}
            max={100}
            ariaLabel="Growth Garden stage progress"
          />
        </div>
      </div>
    </Card>
  );
}
