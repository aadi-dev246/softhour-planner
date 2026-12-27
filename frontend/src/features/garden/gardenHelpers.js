export const PERMITTED_SLOTS = [
  { value: "left-1", label: "Far Left Meadow", zone: "meadow" },
  { value: "left-2", label: "Near Left Meadow", zone: "meadow" },
  { value: "center", label: "Tree Base", zone: "meadow" },
  { value: "right-1", label: "Near Right Meadow", zone: "meadow" },
  { value: "right-2", label: "Far Right Meadow", zone: "meadow" },
  { value: "canopy-1", label: "Left Canopy", zone: "canopy" },
  { value: "canopy-2", label: "Right Canopy", zone: "canopy" },
  { value: "sky-1", label: "Upper Left Sky", zone: "sky" },
  { value: "sky-2", label: "Upper Right Sky", zone: "sky" },
  { value: "foreground-1", label: "Left Foreground", zone: "foreground" },
  { value: "foreground-2", label: "Right Foreground", zone: "foreground" },
];

export const GARDEN_SEASON_THEMES = [
  {
    value: "meadow",
    label: "Meadow",
    description: "Warm cream & sage calm",
  },
  {
    value: "spring",
    label: "Spring",
    description: "Cherry blossom breeze",
  },
  {
    value: "summer",
    label: "Summer",
    description: "Warm sunlight & fireflies",
  },
  {
    value: "autumn",
    label: "Autumn",
    description: "Amber leaves & woodland",
  },
  {
    value: "winter",
    label: "Winter",
    description: "Crisp frost & gentle snow",
  },
];

export const ITEM_SEASON_LABELS = {
  all: "All Seasons",
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
};

export const STAGE_METADATA = [
  { stage: 1, minPoints: 0, name: "Seedling" },
  { stage: 2, minPoints: 100, name: "Sprout" },
  { stage: 3, minPoints: 300, name: "Young Sapling" },
  { stage: 4, minPoints: 700, name: "Blooming Tree" },
  { stage: 5, minPoints: 1500, name: "Ancient Canopy" },
];

export function computeStageProgress(totalPoints, nextStagePoints) {
  if (!nextStagePoints) return 100;
  const safePts = Math.max(0, Number(totalPoints) || 0);
  let currentFloor = 0;
  for (const s of STAGE_METADATA) {
    if (safePts >= s.minPoints) {
      currentFloor = s.minPoints;
    }
  }
  const span = Math.max(1, nextStagePoints - currentFloor);
  return Math.min(100, Math.max(0, Math.round(((safePts - currentFloor) / span) * 100)));
}

export function shouldNotifyReward(gardenAward) {
  return Boolean(gardenAward && Number(gardenAward.points_awarded) > 0);
}

export function getSlotLabel(slotValue) {
  return PERMITTED_SLOTS.find((s) => s.value === slotValue)?.label || slotValue;
}

export function buildSlotOccupancyMap(items = []) {
  const map = {};
  for (const item of items) {
    if (item.is_placed && item.slot_position) {
      map[item.slot_position] = item;
    }
  }
  return map;
}

export function describePlacementOutcome(selectedItem, targetSlot, items = []) {
  if (!selectedItem || !targetSlot) {
    return { action: "none", occupant: null, message: "Select a slot to preview placement." };
  }
  if (selectedItem.is_placed && selectedItem.slot_position === targetSlot) {
    return {
      action: "current",
      occupant: selectedItem,
      message: `Currently placed at ${getSlotLabel(targetSlot)}.`,
    };
  }
  const occupancy = buildSlotOccupancyMap(items);
  const occupant = occupancy[targetSlot] || null;
  if (!occupant) {
    return {
      action: selectedItem.is_placed ? "move" : "place",
      occupant: null,
      message: selectedItem.is_placed
        ? `Moves from ${getSlotLabel(selectedItem.slot_position)} to ${getSlotLabel(targetSlot)}.`
        : `Places ${selectedItem.name} in ${getSlotLabel(targetSlot)}.`,
    };
  }
  if (selectedItem.is_placed && selectedItem.slot_position) {
    return {
      action: "swap",
      occupant,
      message: `Swaps ${selectedItem.name} with ${occupant.name} (${getSlotLabel(selectedItem.slot_position)} ↔ ${getSlotLabel(targetSlot)}).`,
    };
  }
  return {
    action: "replace",
    occupant,
    message: `Replaces ${occupant.name} at ${getSlotLabel(targetSlot)} (${occupant.name} returns to inventory).`,
  };
}

export function filterGardenItems(
  items = [],
  { ownership = "all", category = "all", season = "all" } = {}
) {
  return items.filter((item) => {
    if (ownership === "unlocked" && !item.is_unlocked) return false;
    if (ownership === "locked" && item.is_unlocked) return false;
    if (category !== "all" && item.category !== category) return false;
    if (season !== "all" && item.season !== season) return false;
    return true;
  });
}
