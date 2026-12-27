import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BookOpen,
  Calendar,
  CheckSquare,
  HeartPulse,
  Home,
  Leaf,
  MoreHorizontal,
  Settings,
  Sprout,
  Target,
  Wallet,
  X,
} from "lucide-react";

const PRIMARY_MOBILE = [
  { label: "Home", path: "/", icon: Home },
  { label: "Habits", path: "/habits", icon: Sprout },
  { label: "Tasks", path: "/tasks", icon: CheckSquare },
  { label: "Calendar", path: "/calendar", icon: Calendar },
];

const MORE_MOBILE = [
  { label: "Budget", path: "/budget", icon: Wallet, badge: "Soon" },
  { label: "Reading", path: "/reading", icon: BookOpen, badge: "Soon" },
  { label: "Goals", path: "/goals", icon: Target, badge: "Soon" },
  { label: "Wellness", path: "/wellness", icon: HeartPulse },
  { label: "Garden", path: "/garden", icon: Leaf },
  { label: "Settings", path: "/settings", icon: Settings },
];

export function MobileNav() {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <>
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="absolute inset-x-0 bottom-16 mx-3 rounded-lg border border-border-soft bg-surface p-4 shadow-float"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-sm font-semibold text-ink">All Modules</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close modules menu"
                className="rounded-sm p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MORE_MOBILE.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-accent-secondary text-ink"
                          : "bg-surface-muted text-ink-secondary hover:text-ink"
                      }`
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && (
                      <span className="text-[10px] text-ink-muted">{item.badge}</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border-soft bg-surface/95 px-2 py-2 backdrop-blur lg:hidden"
      >
        {PRIMARY_MOBILE.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                `flex min-w-[56px] flex-col items-center gap-1 rounded-sm px-2 py-1 text-[11px] font-medium transition-colors ${
                  isActive ? "text-accent" : "text-ink-muted hover:text-ink"
                }`
              }
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen((prev) => !prev)}
          aria-expanded={moreOpen}
          aria-label="More navigation modules"
          className={`flex min-w-[56px] flex-col items-center gap-1 rounded-sm px-2 py-1 text-[11px] font-medium transition-colors ${
            moreOpen ? "text-accent" : "text-ink-muted hover:text-ink"
          }`}
        >
          <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
