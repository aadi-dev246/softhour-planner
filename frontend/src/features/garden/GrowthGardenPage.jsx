import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Award, History, Leaf, Sprout, Sun } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { Skeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { getPageTransition } from "../../lib/motion";
import { GardenShop } from "./GardenShop";
import { SeasonalGardenScene } from "./SeasonalGardenScene";
import { gardenApi } from "./gardenApi";
import { GARDEN_SEASON_THEMES, shouldNotifyReward } from "./gardenHelpers";

const TABS = [
  { key: "decorations", label: "Decorations & Seeds", icon: Sprout },
  { key: "achievements", label: "Achievements", icon: Award },
  { key: "ledger", label: "Growth Log", icon: History },
];

export function GrowthGardenPage() {
  const { user } = useAuth();
  const { reducedMotion } = useTheme();
  const { notifyGardenAward } = useToast();
  const transition = getPageTransition(reducedMotion);
  const userTimezone = user?.preferences?.timezone || "UTC";

  const [garden, setGarden] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("decorations");

  const [shaken, setShaken] = useState(false);
  const [shakingBusy, setShakingBusy] = useState(false);
  const [affirmation, setAffirmation] = useState(
    "Tap your tree or press Shake Tree for a quiet moment."
  );

  const [busyItemId, setBusyItemId] = useState(null);
  const [savingSeason, setSavingSeason] = useState(false);

  // 11-slot scene customization state
  const [customizeMode, setCustomizeMode] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("customize") === "1") {
      setCustomizeMode(true);
      const next = new URLSearchParams(searchParams);
      next.delete("customize");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState("left-1");

  const gardenReqIdRef = useRef(0);
  const prefReqIdRef = useRef(0);
  const shakeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const loadGarden = useCallback(async ({ silent = false } = {}) => {
    const reqId = ++gardenReqIdRef.current;
    if (!silent) setLoading(true);
    setError("");
    try {
      const data = await gardenApi.getGarden();
      if (reqId !== gardenReqIdRef.current) return;
      setGarden(data);
    } catch (err) {
      if (reqId !== gardenReqIdRef.current) return;
      setError(err.message || "Unable to load your Growth Garden.");
    } finally {
      if (!silent && reqId === gardenReqIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadGarden();
  }, [loadGarden]);

  const handleShakeTree = async () => {
    if (shakingBusy || customizeMode) return;
    setShakingBusy(true);
    setError("");
    try {
      const res = await gardenApi.shakeTree();
      setAffirmation(res.message);
      setShaken(true);
      if (shakeTimerRef.current) {
        window.clearTimeout(shakeTimerRef.current);
      }
      shakeTimerRef.current = window.setTimeout(() => setShaken(false), 950);
    } catch (err) {
      setError(err.message || "Please wait a moment before shaking again.");
    } finally {
      setShakingBusy(false);
    }
  };

  const handleSeasonChange = async (nextSeason) => {
    if (!garden || savingSeason || garden.season_theme === nextSeason) return;
    const prevSeason = garden.season_theme;
    const reqId = ++prefReqIdRef.current;
    setSavingSeason(true);
    setError("");
    setGarden((prev) => (prev ? { ...prev, season_theme: nextSeason } : prev));
    try {
      const updated = await gardenApi.updatePreferences({ season_theme: nextSeason });
      if (reqId !== prefReqIdRef.current) return;
      setGarden((prev) =>
        prev ? { ...prev, season_theme: updated.season_theme } : prev
      );
    } catch (err) {
      if (reqId !== prefReqIdRef.current) return;
      setGarden((prev) => (prev ? { ...prev, season_theme: prevSeason } : prev));
      setError(err.message || "Unable to update seasonal scene preference.");
    } finally {
      if (reqId === prefReqIdRef.current) {
        setSavingSeason(false);
      }
    }
  };

  const handleTogglePlacement = async (itemId, payload) => {
    if (busyItemId !== null) return;
    setBusyItemId(itemId);
    setError("");
    try {
      const res = await gardenApi.updateItemPlacement(itemId, payload);
      if (shouldNotifyReward(res?.garden_award)) {
        notifyGardenAward(res.garden_award);
      }
      await loadGarden({ silent: true });
    } catch (err) {
      setError(err.message || "Unable to update decoration placement.");
    } finally {
      setBusyItemId(null);
    }
  };

  const handleSelectForScene = (item) => {
    setSelectedItemId(item.id);
    setSelectedSlot(item.slot_position || "left-1");
    setCustomizeMode(true);
  };

  if (loading && !garden) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!garden) {
    return (
      <EmptyState
        icon={Leaf}
        title="Growth Garden unavailable"
        description={error || "Unable to load garden state right now."}
        action={<Button onClick={() => loadGarden()}>Retry</Button>}
      />
    );
  }

  const selectedItem =
    (garden.catalog_items || []).find((i) => i.id === selectedItemId) || null;
  const activeSeasonMeta =
    GARDEN_SEASON_THEMES.find((s) => s.value === garden.season_theme) ||
    GARDEN_SEASON_THEMES[0];

  return (
    <motion.div {...transition} className="space-y-6">
      {/* Top HUD */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-[28px]">
            Growth Garden
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Stage {garden.tree_stage} · {garden.stage_name} · {activeSeasonMeta.label} Scene — Progress never regresses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Badge variant="neutral" className="px-3 py-1.5 text-xs capitalize">
            <Sun className="h-3.5 w-3.5 text-warning" />
            <span>{activeSeasonMeta.label}</span>
          </Badge>
          <Badge variant="sage" className="px-3.5 py-1.5 text-sm">
            <Leaf className="h-4 w-4" />
            <span>{garden.total_points} GP</span>
          </Badge>
        </div>
      </div>

      {/* Seasonal Scene Selector */}
      <Card padding="compact" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-ink-secondary">
            Seasonal Garden Atmosphere
          </span>
          <span className="text-[11px] text-ink-muted">
            {savingSeason ? "Saving preference..." : activeSeasonMeta.description}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Seasonal Garden Atmosphere"
          className="flex flex-wrap gap-2"
        >
          {GARDEN_SEASON_THEMES.map((theme) => {
            const active = garden.season_theme === theme.value;
            return (
              <button
                key={theme.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={savingSeason}
                onClick={() => handleSeasonChange(theme.value)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                  active
                    ? "border-accent bg-accent text-white"
                    : "border-border-soft bg-surface-muted/60 text-ink-secondary hover:text-ink"
                }`}
              >
                {theme.label}
              </button>
            );
          })}
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      )}

      {/* Centerpiece Seasonal Interactive Scene */}
      <SeasonalGardenScene
        garden={garden}
        affirmation={affirmation}
        shaken={shaken}
        shakingBusy={shakingBusy}
        customizeMode={customizeMode}
        selectedItem={selectedItem}
        selectedSlot={selectedSlot}
        busyPlacement={busyItemId !== null}
        onToggleCustomizeMode={() => setCustomizeMode((prev) => !prev)}
        onSelectSlot={(slot) => setSelectedSlot(slot)}
        onConfirmPlacement={(itemId, slot) =>
          handleTogglePlacement(itemId, { is_placed: true, slot_position: slot })
        }
        onClearSelectedItem={() => setSelectedItemId(null)}
        onShakeTree={handleShakeTree}
      />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Growth Garden sections"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const idx = TABS.findIndex((t) => t.key === activeTab);
            const delta = e.key === "ArrowRight" ? 1 : -1;
            const next = TABS[(idx + delta + TABS.length) % TABS.length];
            setActiveTab(next.key);
          }
        }}
        className="flex flex-wrap gap-2"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-accent text-white"
                  : "border border-border-soft bg-surface text-ink-secondary hover:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "decorations" && (
        <GardenShop
          items={garden.catalog_items}
          busyItemId={busyItemId}
          selectedItemId={selectedItemId}
          onTogglePlacement={handleTogglePlacement}
          onSelectForScene={handleSelectForScene}
        />
      )}

      {activeTab === "achievements" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {garden.achievements.map((ach) => (
            <Card key={ach.id} padding="compact" className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-ink">
                    {ach.title}
                  </h3>
                  <p className="text-xs text-ink-secondary">{ach.description}</p>
                </div>
                <Badge variant={ach.is_unlocked ? "success" : "neutral"}>
                  {ach.is_unlocked ? "Earned" : `+${ach.bonus_points} GP`}
                </Badge>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-ink-muted">
                  <span>Progress</span>
                  <span>
                    {Math.min(ach.current_progress, ach.criteria_target)} /{" "}
                    {ach.criteria_target}
                  </span>
                </div>
                <ProgressBar
                  value={Math.min(ach.current_progress, ach.criteria_target)}
                  max={ach.criteria_target}
                  height="sm"
                  tone={ach.is_unlocked ? "success" : "accent"}
                  ariaLabel={`${ach.title} progress`}
                />
                {ach.is_unlocked && ach.unlocked_at && (
                  <p className="pt-0.5 text-[11px] text-ink-muted">
                    Earned{" "}
                    {new Intl.DateTimeFormat("en-US", {
                      timeZone: userTimezone,
                      dateStyle: "medium",
                    }).format(new Date(ach.unlocked_at))}
                  </p>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {activeTab === "ledger" &&
        (garden.recent_events.length === 0 ? (
          <EmptyState
            icon={History}
            title="No Growth Points recorded yet"
            description="Complete a task or tend a habit to earn your first Growth Points."
          />
        ) : (
          <Card className="space-y-2.5">
            {garden.recent_events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-3 rounded-md bg-surface-muted/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {ev.description}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {new Intl.DateTimeFormat("en-US", {
                      timeZone: userTimezone,
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(ev.created_at))}
                  </p>
                </div>
                <Badge variant="sage" className="shrink-0">
                  +{ev.points} GP
                </Badge>
              </div>
            ))}
          </Card>
        ))}
    </motion.div>
  );
}
