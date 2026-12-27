import { motion } from "framer-motion";
import { useTheme } from "../../context/ThemeContext";

const TONE_CLASSES = {
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  water: "bg-water",
};

export function ProgressBar({
  value = 0,
  max = 100,
  tone = "accent",
  height = "md",
  ariaLabel,
  className = "",
}) {
  const { reducedMotion } = useTheme();
  const safeMax = max > 0 ? max : 100;
  const percentage = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));
  const heightClass = height === "sm" ? "h-2" : "h-2.5";

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={percentage}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`w-full overflow-hidden rounded-full bg-surface-muted ${heightClass} ${className}`}
    >
      <motion.div
        initial={false}
        animate={{ width: `${percentage}%` }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.35, ease: "easeOut" }}
        className={`h-full rounded-full ${TONE_CLASSES[tone] || TONE_CLASSES.accent}`}
      />
    </div>
  );
}
