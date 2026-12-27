const VARIANT_CLASSES = {
  primary:
    "bg-accent text-white hover:bg-accent-hover shadow-sm active:scale-[0.98]",
  secondary:
    "bg-surface-muted text-ink hover:bg-accent-secondary/70 border border-border-soft active:scale-[0.98]",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-surface-muted hover:text-ink active:scale-[0.98]",
  danger:
    "bg-danger/10 text-danger hover:bg-danger/20 active:scale-[0.98]",
};

const SIZE_CLASSES = {
  sm: "min-h-[34px] px-3 py-1.5 text-xs",
  md: "min-h-[40px] px-4 py-2 text-sm",
  lg: "min-h-[44px] px-5 py-2.5 text-sm",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
