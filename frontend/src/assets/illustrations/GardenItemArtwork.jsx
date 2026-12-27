export const KNOWN_ASSET_KEYS = [
  "seed_acorn",
  "flower_daisy",
  "deco_stone",
  "flower_lavender",
  "deco_lantern",
  "deco_songbird",
  "flower_fern",
  "deco_bench",
  "flower_cherry_blossom",
  "deco_firefly_jar",
  "deco_mushrooms",
  "flower_snowdrop",
  "deco_frost_crystal",
];

function renderArtworkGroup(assetKey) {
  switch (assetKey) {
    case "seed_acorn":
      return (
        <g data-asset-key="seed_acorn">
          <path d="M0 -13 L0 -16" stroke="#7A5638" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="0" cy="-6" rx="5.5" ry="6.2" fill="#B88352" />
          <path d="M-6 -8 C-6 -13 6 -13 6 -8 Z" fill="#6F4E37" />
          <line x1="-4" y1="-9.5" x2="4" y2="-9.5" stroke="#4F3624" strokeWidth="0.9" />
        </g>
      );

    case "flower_daisy":
      return (
        <g data-asset-key="flower_daisy">
          <path d="M0 0 Q-1 -6 0 -11" stroke="var(--accent-primary)" strokeWidth="1.8" fill="none" />
          <ellipse cx="-3" cy="-4" rx="2.8" ry="1.3" transform="rotate(-25 -3 -4)" fill="var(--accent-primary)" />
          <circle cx="0" cy="-15.5" r="2.3" fill="#FFFDF9" stroke="var(--border-soft)" strokeWidth="0.6" />
          <circle cx="0" cy="-8.5" r="2.3" fill="#FFFDF9" stroke="var(--border-soft)" strokeWidth="0.6" />
          <circle cx="-3.5" cy="-12" r="2.3" fill="#FFFDF9" stroke="var(--border-soft)" strokeWidth="0.6" />
          <circle cx="3.5" cy="-12" r="2.3" fill="#FFFDF9" stroke="var(--border-soft)" strokeWidth="0.6" />
          <circle cx="-2.4" cy="-14.4" r="2.1" fill="#FFFDF9" />
          <circle cx="2.4" cy="-14.4" r="2.1" fill="#FFFDF9" />
          <circle cx="0" cy="-12" r="2.4" fill="var(--status-warning)" />
        </g>
      );

    case "deco_stone":
      return (
        <g data-asset-key="deco_stone">
          <ellipse cx="0" cy="-3.5" rx="9" ry="4.5" fill="#8C948A" />
          <ellipse cx="-2" cy="-5" rx="4.2" ry="2" fill="var(--accent-primary)" opacity="0.78" />
          <ellipse cx="3.5" cy="-4" rx="2.5" ry="1.3" fill="var(--accent-secondary)" opacity="0.85" />
        </g>
      );

    case "flower_lavender":
      return (
        <g data-asset-key="flower_lavender">
          <line x1="-2.5" y1="0" x2="-3.5" y2="-13" stroke="var(--accent-primary)" strokeWidth="1.4" />
          <line x1="2" y1="0" x2="3" y2="-14" stroke="var(--accent-primary)" strokeWidth="1.4" />
          <ellipse cx="-3.8" cy="-11" rx="2" ry="3" fill="#9D7BB0" />
          <ellipse cx="-4" cy="-14.5" rx="1.7" ry="2.4" fill="#B696C7" />
          <ellipse cx="2.8" cy="-11.5" rx="2" ry="3" fill="#8E6BA3" />
          <ellipse cx="3.2" cy="-15" rx="1.7" ry="2.4" fill="#B696C7" />
        </g>
      );

    case "deco_lantern":
      return (
        <g data-asset-key="deco_lantern">
          <line x1="0" y1="-17" x2="0" y2="-13" stroke="var(--text-secondary)" strokeWidth="1.5" />
          <path d="M-5 -12 L5 -12 L4 -14 L-4 -14 Z" fill="var(--text-secondary)" />
          <rect x="-4.5" y="-12" width="9" height="10" rx="2" fill="var(--status-warning)" opacity="0.9" />
          <rect x="-2.2" y="-9.5" width="4.4" height="5" rx="1" fill="#FFF7D6" />
          <line x1="-5.5" y1="-2" x2="5.5" y2="-2" stroke="var(--text-secondary)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );

    case "deco_songbird":
      return (
        <g data-asset-key="deco_songbird">
          <line x1="-5" y1="-1" x2="5" y2="-1" stroke="#7A5638" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="-0.5" cy="-6.5" rx="5.5" ry="3.8" fill="var(--status-water)" />
          <ellipse cx="-1.5" cy="-6.5" rx="3" ry="2" fill="#FFFFFF" opacity="0.35" />
          <circle cx="4.5" cy="-9" r="2.8" fill="var(--status-water)" />
          <circle cx="5.2" cy="-9.4" r="0.6" fill="#1F2421" />
          <polygon points="7,-9 10.5,-8 7,-7" fill="var(--status-warning)" />
          <path d="M-6 -7.5 L-9.5 -9.5 L-8 -5.5 Z" fill="var(--status-water)" />
        </g>
      );

    case "flower_fern":
      return (
        <g data-asset-key="flower_fern">
          <path d="M0 0 Q-5 -9 -9 -12" stroke="#6E9987" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d="M0 0 Q0 -11 0 -16" stroke="#7FA896" strokeWidth="1.7" fill="none" strokeLinecap="round" />
          <path d="M0 0 Q5 -9 9 -12" stroke="#6E9987" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <circle cx="-9" cy="-12" r="1.6" fill="#B6D1C4" />
          <circle cx="0" cy="-16" r="1.8" fill="#CBE0D6" />
          <circle cx="9" cy="-12" r="1.6" fill="#B6D1C4" />
        </g>
      );

    case "deco_bench":
      return (
        <g data-asset-key="deco_bench">
          <rect x="-10" y="-12" width="20" height="4" rx="1" fill="#A6744C" />
          <rect x="-11" y="-7" width="22" height="2.6" rx="0.8" fill="#8C5D38" />
          <line x1="-8" y1="-12" x2="-8" y2="0" stroke="#634024" strokeWidth="1.8" />
          <line x1="8" y1="-12" x2="8" y2="0" stroke="#634024" strokeWidth="1.8" />
        </g>
      );

    case "flower_cherry_blossom":
      return (
        <g data-asset-key="flower_cherry_blossom">
          <path d="M-7 0 Q-1 -6 6 -12" stroke="#7C5846" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <g transform="translate(0, -10)">
            <circle cx="0" cy="-3" r="2.5" fill="#F4B6C2" />
            <circle cx="2.8" cy="-0.8" r="2.5" fill="#F4B6C2" />
            <circle cx="1.8" cy="2.4" r="2.5" fill="#F4B6C2" />
            <circle cx="-1.8" cy="2.4" r="2.5" fill="#F4B6C2" />
            <circle cx="-2.8" cy="-0.8" r="2.5" fill="#F4B6C2" />
            <circle cx="0" cy="0" r="1.3" fill="#E87A90" />
          </g>
          <circle cx="-4" cy="-6" r="2.4" fill="#FAD2DB" />
          <circle cx="6" cy="-14" r="2.2" fill="#FAD2DB" />
        </g>
      );

    case "deco_firefly_jar":
      return (
        <g data-asset-key="deco_firefly_jar">
          <rect x="-4" y="-15" width="8" height="2.2" rx="0.8" fill="#8C6239" />
          <rect x="-5.5" y="-12.8" width="11" height="12" rx="2.8" fill="#DDF0EC" fillOpacity="0.45" stroke="#8EB3AA" strokeWidth="1.2" />
          <circle cx="-1.8" cy="-8.5" r="1.5" fill="#FFE066" />
          <circle cx="2.2" cy="-5.2" r="1.6" fill="#FFE066" />
          <circle cx="0.4" cy="-10.2" r="1.1" fill="#FFF3B0" />
        </g>
      );

    case "deco_mushrooms":
      return (
        <g data-asset-key="deco_mushrooms">
          <rect x="-5.5" y="-6" width="3" height="6" rx="1" fill="#F2E6D8" />
          <path d="M-9.5 -6 C-9.5 -12 -1.5 -12 -1.5 -6 Z" fill="#C96A4B" />
          <circle cx="-6" cy="-8.5" r="0.9" fill="#FFF5EB" />
          <circle cx="-3.5" cy="-7.8" r="0.7" fill="#FFF5EB" />
          <rect x="2" y="-8.5" width="3.5" height="8.5" rx="1.2" fill="#F2E6D8" />
          <path d="M-1 -8 C-1 -15 8.5 -15 8.5 -8 Z" fill="#D98245" />
          <circle cx="2.5" cy="-11" r="1.1" fill="#FFF5EB" />
          <circle cx="5.5" cy="-10" r="0.9" fill="#FFF5EB" />
        </g>
      );

    case "flower_snowdrop":
      return (
        <g data-asset-key="flower_snowdrop">
          <path d="M0 0 Q0 -11 4 -14 Q6 -14 7 -11" stroke="#6B9E78" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <path d="M4 -11 C2 -7 4 -4 7 -4 C10 -4 11 -7 8 -11 Z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.9" />
          <path d="M-2 0 Q-4 -6 -6 -9" stroke="#6B9E78" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </g>
      );

    case "deco_frost_crystal":
      return (
        <g data-asset-key="deco_frost_crystal">
          <polygon points="0,-16 3,-9 10,-9 4.5,-5 6.5,0 0,-3.5 -6.5,0 -4.5,-5 -10,-9 -3,-9" fill="#B8D8EE" fillOpacity="0.88" stroke="#7AAAD1" strokeWidth="1" />
          <circle cx="0" cy="-7.5" r="2" fill="#F0F8FF" />
        </g>
      );

    default:
      return (
        <g data-asset-key={assetKey || "unknown"}>
          <circle cx="0" cy="-6" r="5" fill="var(--accent-primary)" opacity="0.7" />
        </g>
      );
  }
}

export function GardenItemSceneSprite({ assetKey, x, y }) {
  return <g transform={`translate(${x}, ${y})`}>{renderArtworkGroup(assetKey)}</g>;
}

export function GardenItemIcon({ assetKey, className = "h-10 w-10" }) {
  return (
    <svg
      viewBox="-14 -20 28 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {renderArtworkGroup(assetKey)}
    </svg>
  );
}
