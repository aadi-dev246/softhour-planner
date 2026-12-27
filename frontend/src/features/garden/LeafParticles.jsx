import { motion } from "framer-motion";
import { useTheme } from "../../context/ThemeContext";

const PARTICLES = [
  { id: 1, left: "32%", delay: 0, dx: -18, dy: 82, rot: -45 },
  { id: 2, left: "44%", delay: 0.05, dx: 14, dy: 90, rot: 35 },
  { id: 3, left: "56%", delay: 0.08, dx: -12, dy: 88, rot: -25 },
  { id: 4, left: "64%", delay: 0.12, dx: 22, dy: 76, rot: 55 },
  { id: 5, left: "38%", delay: 0.15, dx: -24, dy: 94, rot: -60 },
  { id: 6, left: "52%", delay: 0.18, dx: 10, dy: 84, rot: 25 },
  { id: 7, left: "48%", delay: 0.22, dx: -8, dy: 92, rot: -35 },
  { id: 8, left: "60%", delay: 0.25, dx: 18, dy: 80, rot: 40 },
];

export function LeafParticles({ active = false }) {
  const { reducedMotion } = useTheme();
  if (!active || reducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 0.95, x: 0, y: 24, rotate: 0 }}
          animate={{ opacity: 0, x: p.dx, y: p.dy, rotate: p.rot }}
          transition={{ duration: 1.0, delay: p.delay, ease: "easeOut" }}
          style={{ left: p.left }}
          className="absolute top-6 h-2.5 w-4 rounded-full bg-accent/80"
        />
      ))}
    </div>
  );
}
