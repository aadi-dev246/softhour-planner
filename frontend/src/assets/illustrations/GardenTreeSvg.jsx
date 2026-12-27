import { motion } from "framer-motion";
import { useTheme } from "../../context/ThemeContext";
import { GardenItemSceneSprite } from "./GardenItemArtwork";

export const SLOT_COORDS = {
  "sky-1": { x: 30, y: 30, label: "Upper Left Sky" },
  "sky-2": { x: 170, y: 30, label: "Upper Right Sky" },
  "canopy-1": { x: 64, y: 58, label: "Left Canopy" },
  "canopy-2": { x: 136, y: 58, label: "Right Canopy" },
  "left-1": { x: 32, y: 114, label: "Far Left Meadow" },
  "left-2": { x: 58, y: 124, label: "Near Left Meadow" },
  center: { x: 100, y: 132, label: "Tree Base" },
  "right-1": { x: 142, y: 124, label: "Near Right Meadow" },
  "right-2": { x: 168, y: 114, label: "Far Right Meadow" },
  "foreground-1": { x: 48, y: 141, label: "Left Foreground" },
  "foreground-2": { x: 152, y: 141, label: "Right Foreground" },
};

const SEASON_HILL_FILL = {
  meadow: "var(--accent-secondary)",
  spring: "#D8E8D4",
  summer: "#C4DEC0",
  autumn: "#DFC8A6",
  winter: "#DCE4EE",
};

const SEASON_CANOPY_ACCENT = {
  meadow: "var(--accent-primary)",
  spring: "#7BA888",
  summer: "#5C8E6B",
  autumn: "#C67D4B",
  winter: "#8AA2B8",
};

function PlacedDecoration({ item }) {
  const pos = SLOT_COORDS[item.slot_position] || SLOT_COORDS.center;
  return <GardenItemSceneSprite assetKey={item.asset_key} x={pos.x} y={pos.y} />;
}

export function GardenTreeSvg({
  stage = 1,
  placedItems = [],
  shaken = false,
  onClick,
  size = "lg",
  seasonTheme = "meadow",
  customizeMode = false,
  selectedSlot = null,
  onSelectSlot,
  occupancyMap = {},
  className = "",
}) {
  const { reducedMotion } = useTheme();
  const safeStage = Math.min(5, Math.max(1, Number(stage) || 1));
  const sizeClass = size === "sm" ? "h-32 w-40" : "h-60 w-full max-w-[340px] sm:h-72 sm:max-w-[400px]";
  const hillFill = SEASON_HILL_FILL[seasonTheme] || SEASON_HILL_FILL.meadow;
  const canopyColor = SEASON_CANOPY_ACCENT[seasonTheme] || SEASON_CANOPY_ACCENT.meadow;

  const svgContent = (
    <svg
      viewBox="0 0 200 155"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={sizeClass}
    >
      {/* Seasonal subtle sky accent */}
      {seasonTheme === "summer" && (
        <circle cx="170" cy="24" r="10" fill="#F4C95D" opacity="0.45" />
      )}
      {seasonTheme === "winter" && (
        <>
          <circle cx="28" cy="24" r="1.8" fill="#E2E8F0" opacity="0.8" />
          <circle cx="164" cy="20" r="2.2" fill="#E2E8F0" opacity="0.8" />
          <circle cx="142" cy="36" r="1.5" fill="#E2E8F0" opacity="0.7" />
        </>
      )}
      {seasonTheme === "spring" && (
        <>
          <circle cx="38" cy="28" r="2.2" fill="#F4B6C2" opacity="0.75" />
          <circle cx="156" cy="26" r="2" fill="#FAD2DB" opacity="0.75" />
        </>
      )}
      {seasonTheme === "autumn" && (
        <>
          <ellipse cx="40" cy="26" rx="2.8" ry="1.5" transform="rotate(-20 40 26)" fill="#D98245" opacity="0.7" />
          <ellipse cx="158" cy="32" rx="2.6" ry="1.4" transform="rotate(25 158 32)" fill="#C96A4B" opacity="0.7" />
        </>
      )}

      {/* Meadow hill */}
      <ellipse
        cx="100"
        cy="134"
        rx="82"
        ry="15"
        fill={hillFill}
        opacity="0.78"
      />

      {/* Stage 1: Seedling */}
      {safeStage === 1 && (
        <g>
          <path d="M100 128V104" stroke={canopyColor} strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="92" cy="104" rx="8" ry="4.5" transform="rotate(-25 92 104)" fill={canopyColor} />
          <ellipse cx="108" cy="104" rx="8" ry="4.5" transform="rotate(25 108 104)" fill={canopyColor} opacity="0.85" />
        </g>
      )}

      {/* Stage 2: Sprout */}
      {safeStage === 2 && (
        <g>
          <path d="M100 128V84" stroke={canopyColor} strokeWidth="4.5" strokeLinecap="round" />
          <ellipse cx="88" cy="104" rx="11" ry="6" transform="rotate(-28 88 104)" fill={canopyColor} opacity="0.85" />
          <ellipse cx="112" cy="96" rx="11" ry="6" transform="rotate(24 112 96)" fill={canopyColor} opacity="0.9" />
          <circle cx="100" cy="78" r="13" fill={canopyColor} opacity="0.9" />
          <circle cx="100" cy="74" r="7" fill={hillFill} opacity="0.7" />
        </g>
      )}

      {/* Stage 3: Young Sapling */}
      {safeStage === 3 && (
        <g>
          <path
            d="M100 128V68M100 96L80 80M100 88L120 74"
            stroke="var(--status-warning)"
            strokeWidth="6.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="100" cy="56" r="24" fill={canopyColor} opacity="0.9" />
          <circle cx="78" cy="68" r="16" fill={canopyColor} opacity="0.82" />
          <circle cx="122" cy="66" r="17" fill={canopyColor} opacity="0.84" />
          <circle cx="100" cy="42" r="14" fill={hillFill} opacity="0.65" />
        </g>
      )}

      {/* Stage 4: Blooming Tree */}
      {safeStage === 4 && (
        <g>
          <path
            d="M100 130V58M100 94L72 74M100 84L128 66"
            stroke="var(--status-warning)"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.88"
          />
          <circle cx="100" cy="48" r="30" fill={canopyColor} opacity="0.92" />
          <circle cx="70" cy="62" r="22" fill={canopyColor} opacity="0.84" />
          <circle cx="130" cy="60" r="22" fill={canopyColor} opacity="0.86" />
          <circle cx="100" cy="34" r="18" fill={hillFill} opacity="0.65" />
          <circle cx="76" cy="54" r="3.5" fill="var(--bg-surface)" />
          <circle cx="118" cy="48" r="3.5" fill="var(--bg-surface)" />
          <circle cx="96" cy="66" r="3" fill="var(--bg-surface)" />
          <circle cx="128" cy="66" r="3" fill="var(--bg-surface)" />
        </g>
      )}

      {/* Stage 5: Ancient Canopy */}
      {safeStage === 5 && (
        <g>
          <path
            d="M100 132V52M100 96L64 70M100 86L136 62M92 132C94 122 98 118 100 116C102 118 106 122 108 132"
            stroke="var(--status-warning)"
            strokeWidth="10"
            strokeLinecap="round"
            opacity="0.9"
          />
          <circle cx="100" cy="44" r="36" fill={canopyColor} opacity="0.95" />
          <circle cx="62" cy="60" r="26" fill={canopyColor} opacity="0.86" />
          <circle cx="138" cy="58" r="26" fill={canopyColor} opacity="0.88" />
          <circle cx="80" cy="34" r="20" fill={hillFill} opacity="0.55" />
          <circle cx="120" cy="34" r="20" fill={hillFill} opacity="0.55" />
          <circle cx="72" cy="52" r="4" fill="var(--bg-surface)" />
          <circle cx="126" cy="46" r="4" fill="var(--bg-surface)" />
          <circle cx="100" cy="30" r="3.5" fill="var(--status-warning)" opacity="0.85" />
          <circle cx="88" cy="66" r="3.5" fill="var(--bg-surface)" />
          <circle cx="116" cy="68" r="3" fill="var(--status-warning)" opacity="0.8" />
        </g>
      )}

      {/* Placed Unlocked Items */}
      <g className={customizeMode ? "pointer-events-none" : undefined}>
        {placedItems
          .filter((item) => item.is_placed)
          .map((item) => (
            <PlacedDecoration key={item.id} item={item} />
          ))}
      </g>

      {/* Interactive 11-slot markers shown only in Customize Mode */}
      {customizeMode &&
        Object.entries(SLOT_COORDS).map(([slotKey, pos]) => {
          const occupied = Boolean(occupancyMap[slotKey]);
          const isSelected = selectedSlot === slotKey;
          return (
            <g
              key={slotKey}
              transform={`translate(${pos.x}, ${pos.y})`}
              onClick={() => onSelectSlot?.(slotKey)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`Select slot ${pos.label}${occupied ? ` (occupied by ${occupancyMap[slotKey].name})` : " (empty)"}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectSlot?.(slotKey);
                }
              }}
            >
              <circle
                cx="0"
                cy="-4"
                r={isSelected ? "9" : "7"}
                fill={
                  isSelected
                    ? "var(--accent-primary)"
                    : occupied
                    ? "var(--status-warning)"
                    : "var(--bg-surface)"
                }
                fillOpacity={isSelected ? "0.35" : "0.65"}
                stroke={
                  isSelected
                    ? "var(--accent-primary)"
                    : occupied
                    ? "var(--status-warning)"
                    : "var(--text-muted)"
                }
                strokeWidth={isSelected ? "2" : "1.2"}
                strokeDasharray={occupied || isSelected ? undefined : "2 2"}
              />
            </g>
          );
        })}
    </svg>
  );

  if (customizeMode) {
    return (
      <div
        className={`relative flex items-center justify-center rounded-lg p-2 ${className}`}
      >
        {svgContent}
      </div>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={`Interact with your Stage ${safeStage} Growth Garden tree`}
      animate={
        reducedMotion
          ? undefined
          : shaken
            ? { rotate: [0, -3, 3, -2, 1.5, 0] }
            : { rotate: 0 }
      }
      transition={{ duration: 0.55, ease: "easeInOut" }}
      whileHover={reducedMotion ? undefined : { scale: 1.02 }}
      className={`group relative flex cursor-pointer items-center justify-center rounded-lg p-2 focus-visible:outline-none ${className}`}
    >
      {svgContent}
    </motion.button>
  );
}
