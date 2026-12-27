import { Leaf, Moon, Sprout, Sun } from "lucide-react";
import { MeadowBannerSvg } from "../../assets/illustrations/MeadowBannerSvg";
import { Card } from "../../components/ui/Card";
import { useTheme } from "../../context/ThemeContext";

export function AuthLayout({ title, subtitle, children }) {
  const { isDark, themeLabel, toggleTheme } = useTheme();

  return (
    <div className="relative flex min-h-screen flex-col bg-canvas text-ink">
      <div className="flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-secondary text-accent">
            <Leaf className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <span className="font-display text-lg font-semibold text-ink">
            Softhour Planner
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch theme (current: ${themeLabel})`}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border-soft bg-surface px-3.5 py-1.5 text-xs font-medium text-ink shadow-sm transition-colors hover:bg-surface-muted"
        >
          {isDark ? (
            <Moon className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
          ) : (
            <Sun className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
          )}
          <span>{themeLabel}</span>
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-6 sm:px-6">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="hidden space-y-6 lg:col-span-6 lg:block">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-secondary/70 px-3 py-1 text-xs font-medium text-ink">
                <Sprout className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                <span>Cozy Nature Productivity</span>
              </span>
              <h1 className="font-display text-3xl font-semibold leading-tight text-ink">
                Your life, one calm dashboard.
              </h1>
              <p className="max-w-md text-sm text-ink-secondary">
                Organize daily priorities, tend gentle habits, and watch your personal Growth Garden flourish without guilt or clutter.
              </p>
            </div>

            <Card className="overflow-hidden bg-surface/80">
              <MeadowBannerSvg className="h-auto w-full" />
            </Card>
          </div>

          <div className="lg:col-span-6">
            <Card className="mx-auto w-full max-w-md space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-semibold text-ink">{title}</h2>
                <p className="text-sm text-ink-secondary">{subtitle}</p>
              </div>
              {children}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
