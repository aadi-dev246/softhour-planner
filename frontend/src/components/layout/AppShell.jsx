import { Suspense, lazy, useEffect, useState } from "react";
import { Leaf, LogOut, Moon, Search, Sun } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { ConnectivityBanner } from "../../features/pwa/ConnectivityBanner";
import { PwaUpdateBanner } from "../../features/pwa/PwaUpdateBanner";
import { shouldOpenCommandPalette } from "../../features/command-palette/commandRegistry";
import { MobileNav } from "./MobileNav";
import { Sidebar } from "./Sidebar";

const LazyCommandPaletteModal = lazy(() =>
  import("../../features/command-palette/CommandPaletteModal")
);

export function AppShell({ children }) {
  const { isDark, themeLabel, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMounted, setPaletteMounted] = useState(false);

  const openPalette = () => {
    setPaletteMounted(true);
    setPaletteOpen(true);
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (shouldOpenCommandPalette(e, { isAuthenticated })) {
        e.preventDefault();
        openPalette();
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [isAuthenticated]);
  const displayName = user?.display_name || "Friend";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-canvas text-ink">
      <Sidebar onOpenCommandPalette={openPalette} />

      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        <header className="flex items-center justify-between border-b border-border-soft bg-surface px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent-secondary text-accent">
              <Leaf className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="font-display text-base font-semibold text-ink">
              Softhour
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openPalette}
              aria-label="Open command palette"
              title="Command Palette (Ctrl/Cmd + K)"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border-soft bg-surface-muted text-ink-muted hover:text-ink"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch theme (current: ${themeLabel})`}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border-soft bg-surface-muted px-3 py-1 text-xs font-medium text-ink"
            >
              {isDark ? (
                <Moon className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              ) : (
                <Sun className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              )}
              <span>{themeLabel}</span>
            </button>
            <span
              title={displayName}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white"
            >
              {initials}
            </span>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border-soft bg-surface-muted text-ink-muted hover:text-danger"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <ConnectivityBanner />
          <PwaUpdateBanner />
          {children}
        </main>
      </div>

      <MobileNav />

      {paletteMounted && (
        <Suspense fallback={null}>
          <LazyCommandPaletteModal
            isOpen={paletteOpen}
            onClose={() => setPaletteOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
