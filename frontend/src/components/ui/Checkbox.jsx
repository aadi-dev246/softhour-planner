import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

export function Checkbox({
  checked = false,
  onChange,
  ariaLabel,
  className = "",
}) {
  const { reducedMotion } = useTheme();

  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange?.(!checked)}
      whileTap={reducedMotion ? undefined : { scale: 0.9 }}
      animate={
        reducedMotion
          ? undefined
          : checked
            ? { scale: [0.95, 1.08, 1] }
            : { scale: 1 }
      }
      transition={{ duration: 0.2 }}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border transition-colors ${
        checked
          ? "border-accent bg-accent text-white"
          : "border-border-soft bg-surface-muted hover:border-accent/60"
      } ${className}`}
    >
      {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
    </motion.button>
  );
}
