export function Select({ label, id, error, children, className = "", ...props }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink-secondary">
          {label}
        </label>
      )}
      <select
        id={id}
        className={`w-full rounded-md border bg-surface-muted px-3.5 py-2 text-sm text-ink transition-colors focus:border-accent focus:bg-surface focus:outline-none ${
          error ? "border-danger" : "border-border-soft"
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
