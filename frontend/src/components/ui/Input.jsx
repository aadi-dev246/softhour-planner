export function Input({
  label,
  id,
  error,
  hint,
  className = "",
  ...props
}) {
  const errorId = error && id ? `${id}-error` : undefined;
  const hintId = !error && hint && id ? `${id}-hint` : undefined;
  const describedBy = errorId || hintId;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink-secondary">
          {label}
        </label>
      )}
      <input
        id={id}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedBy}
        className={`w-full rounded-md border bg-surface-muted px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-accent focus:bg-surface focus:outline-none ${
          error ? "border-danger" : "border-border-soft"
        } ${className}`}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[11px] text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
