import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Sparkles, Sprout, X } from "lucide-react";
import { useTheme } from "./ThemeContext";

const ToastContext = createContext(null);

const TONE_STYLES = {
  sage: "border-accent/40 bg-surface text-ink",
  success: "border-success/40 bg-surface text-ink",
  warning: "border-warning/40 bg-surface text-ink",
  error: "border-danger/40 bg-surface text-ink",
};

const TONE_ICONS = {
  sage: Sprout,
  success: CheckCircle2,
  warning: Sparkles,
  error: AlertCircle,
};

export function ToastProvider({ children }) {
  const { reducedMotion } = useTheme();
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, description = "", tone = "sage", durationMs = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      if (durationMs > 0 && typeof window !== "undefined") {
        window.setTimeout(() => dismissToast(id), durationMs);
      }
      return id;
    },
    [dismissToast]
  );

  const notifyGardenAward = useCallback(
    (gardenAward) => {
      if (!gardenAward || gardenAward.points_awarded <= 0) {
        return;
      }
      addToast({
        title: `+${gardenAward.points_awarded} GP`,
        description: `Growth Garden: ${gardenAward.total_points} GP (${gardenAward.stage_name})`,
        tone: "sage",
      });

      if (gardenAward.newly_unlocked_achievements?.length > 0) {
        addToast({
          title: "Achievement Unlocked",
          description: `Unlocked: ${gardenAward.newly_unlocked_achievements.join(", ")}`,
          tone: "success",
          durationMs: 5000,
        });
      }

      if (gardenAward.newly_unlocked_items?.length > 0) {
        addToast({
          title: "New Garden Decoration",
          description: `Unlocked: ${gardenAward.newly_unlocked_items.join(", ")}`,
          tone: "warning",
          durationMs: 5000,
        });
      }
    },
    [addToast]
  );

  const value = useMemo(
    () => ({ addToast, dismissToast, notifyGardenAward }),
    [addToast, dismissToast, notifyGardenAward]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-full max-w-xs flex-col gap-2 lg:bottom-5"
      >
        {toasts.map((toast) => {
          const Icon = TONE_ICONS[toast.tone] || Sprout;
          return (
            <motion.div
              key={toast.id}
              initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: reducedMotion ? 0 : 0.16 }}
              className={`pointer-events-auto flex items-start justify-between gap-2.5 rounded-md border p-3.5 shadow-float ${
                TONE_STYLES[toast.tone] || TONE_STYLES.sage
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{toast.title}</p>
                  {toast.description && (
                    <p className="text-xs text-ink-secondary">{toast.description}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-sm p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
