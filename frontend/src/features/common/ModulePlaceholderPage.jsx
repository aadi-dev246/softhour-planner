import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowLeft, Sprout } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useTheme } from "../../context/ThemeContext";
import { getPageTransition } from "../../lib/motion";

export function ModulePlaceholderPage({ title, phaseLabel, description }) {
  const { reducedMotion } = useTheme();
  const transition = getPageTransition(reducedMotion);

  return (
    <motion.div {...transition} className="space-y-6">
      <Card className="flex flex-col items-start gap-4 py-10">
        <span className="flex h-11 w-11 items-center justify-center rounded-md bg-accent-secondary text-accent">
          <Sprout className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <Badge variant="sage">{phaseLabel}</Badge>
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-semibold text-ink">{title}</h1>
          <p className="max-w-xl text-sm text-ink-secondary">{description}</p>
        </div>
        <Link to="/">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            <span>Back to Home Dashboard</span>
          </Button>
        </Link>
      </Card>
    </motion.div>
  );
}
