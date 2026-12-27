export function MeadowBannerSvg({ className = "" }) {
  return (
    <svg
      viewBox="0 0 280 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="215"
        cy="34"
        r="18"
        fill="var(--accent-secondary)"
        opacity="0.85"
      />
      <circle
        cx="215"
        cy="34"
        r="11"
        fill="var(--status-warning)"
        opacity="0.55"
      />
      <path
        d="M0 92C45 70 98 68 148 84C198 100 240 82 280 72V120H0V92Z"
        fill="var(--accent-secondary)"
        opacity="0.65"
      />
      <path
        d="M0 104C58 88 122 92 178 102C225 110 256 96 280 92V120H0V104Z"
        fill="var(--accent-primary)"
        opacity="0.32"
      />
      {/* Gentle stylized trees */}
      <g>
        <rect x="64" y="64" width="4" height="22" rx="2" fill="var(--text-secondary)" opacity="0.5" />
        <circle cx="66" cy="56" r="14" fill="var(--accent-primary)" opacity="0.75" />
        <circle cx="57" cy="62" r="9" fill="var(--accent-primary)" opacity="0.6" />
        <circle cx="75" cy="62" r="9" fill="var(--accent-primary)" opacity="0.6" />
      </g>
      <g>
        <rect x="114" y="72" width="3.5" height="16" rx="1.75" fill="var(--text-secondary)" opacity="0.45" />
        <circle cx="115.75" cy="65" r="10" fill="var(--accent-primary)" opacity="0.6" />
      </g>
      {/* Subtle floating leaves */}
      <ellipse cx="164" cy="46" rx="4" ry="2.2" transform="rotate(-25 164 46)" fill="var(--accent-primary)" opacity="0.55" />
      <ellipse cx="184" cy="60" rx="3.2" ry="1.8" transform="rotate(18 184 60)" fill="var(--accent-primary)" opacity="0.45" />
    </svg>
  );
}
