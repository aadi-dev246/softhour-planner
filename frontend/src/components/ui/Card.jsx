export function Card({
  children,
  className = "",
  interactive = false,
  padding = "default",
  ...props
}) {
  const paddingClass =
    padding === "none" ? "" : padding === "compact" ? "p-4" : "p-5 sm:p-6";
  const interactiveClass = interactive
    ? "transition-all duration-150 hover:-translate-y-0.5 hover:shadow-float"
    : "transition-colors duration-150";

  return (
    <div
      className={`rounded-lg border border-border-soft bg-surface shadow-card ${paddingClass} ${interactiveClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
