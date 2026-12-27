import { NavLink } from "react-router-dom";
import {
  BookOpen,
  Calendar,
  CheckSquare,
  HeartPulse,
  Home,
  Leaf,
  LogOut,
  Moon,
  Search,
  Settings,
  Sprout,
  Sun,
  Target,
  Wallet,
} from "lucide-react";
import { MODULE_REGISTRY } from "../../app/moduleRegistry";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

const ICON_MAP = {
  dashboard: Home,
  habits: Sprout,
  tasks: CheckSquare,
  calendar: Calendar,
  budget: Wallet,
  reading: BookOpen,
  goals: Target,
  wellness: HeartPulse,
  garden: Leaf,
  settings: Settings,
};

export function Sidebar({ onOpenCommandPalette }) {
  const { isDark, themeLabel, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const displayName = user?.display_name || "Friend";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
  const mainNav = MODULE_REGISTRY.filter((m) => m.key !== "settings");
  const settingsItem = MODULE_REGISTRY.find((m) => m.key === "settings");

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-border-soft bg-surface px-4 py-6 lg:flex">
      <div className="mb-7 flex items-center gap-3 px-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent-secondary text-accent">
          <Leaf className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold leading-tight text-ink">
            Softhour
          </p>
          <p className="truncate text-xs text-ink-muted">Your life, one calm dashboard.</p>
        </div>
      </div>

      {onOpenCommandPalette && (
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette (Ctrl+K or Cmd+K)"
          className="mb-4 flex w-full items-center justify-between rounded-md border border-border-soft bg-surface-muted/70 px-3 py-2 text-xs text-ink-muted transition-colors hover:border-accent/40 hover:text-ink"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Quick jump...</span>
          </span>
          <kbd className="rounded border border-border-soft bg-surface px-1.5 py-0.5 text-[10px] font-medium">
            ⌘K
          </kbd>
        </button>
      )}

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 overflow-y-auto pr-1">
        {mainNav.map((item) => {
          const Icon = ICON_MAP[item.key] || Leaf;
          return (
            <NavLink
              key={item.key}
              to={item.path}
              end={item.path === "/"}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-accent-secondary text-ink shadow-sm"
                    : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{item.label}</span>
              </span>
              {!item.implemented && (
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                  Soon
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-5 space-y-2.5 border-t border-border-soft pt-4">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch theme (current: ${themeLabel})`}
          className="flex w-full items-center justify-between rounded-md border border-border-soft bg-surface-muted px-3 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-accent-secondary/60"
        >
          <span className="flex items-center gap-2.5">
            {isDark ? (
              <Moon className="h-4 w-4 text-accent" strokeWidth={1.75} />
            ) : (
              <Sun className="h-4 w-4 text-accent" strokeWidth={1.75} />
            )}
            <span>{themeLabel}</span>
          </span>
          <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-ink-muted">
            {isDark ? "Dark" : "Light"}
          </span>
        </button>

        {settingsItem && (
          <NavLink
            to={settingsItem.path}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-accent-secondary text-ink"
                  : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
              }`
            }
          >
            <Settings className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{settingsItem.label}</span>
          </NavLink>
        )}

        <div className="flex items-center justify-between gap-2 rounded-md bg-surface-muted/70 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{displayName}</p>
              <p className="truncate text-[11px] text-ink-muted">
                {user?.email || "Calm Workspace"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-sm p-1.5 text-ink-muted transition-colors hover:bg-surface hover:text-danger"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </aside>
  );
}
