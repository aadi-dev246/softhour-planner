import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { BarChart3, Droplets, Moon, Smile, Wind } from "lucide-react";
import { Card } from "../../../components/ui/Card";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useAuth } from "../../../context/AuthContext";
import { useTheme } from "../../../context/ThemeContext";
import { getTodayInTimeZone } from "../../../lib/dateUtils";
import { getPageTransition } from "../../../lib/motion";
import { wellnessApi } from "../api/wellnessApi";
import { BreathingPlayer } from "../components/BreathingPlayer";
import { MoodJournalPanel } from "../components/MoodJournalPanel";
import { SleepTrackerPanel } from "../components/SleepTrackerPanel";
import { WaterTrackerPanel } from "../components/WaterTrackerPanel";
import { migrateLegacyWaterForUser } from "../utils/waterMigration";
import { MOOD_MAP } from "../utils/wellnessHelpers";

const LazyWellnessInsightsCharts = lazy(() =>
  import("../components/WellnessInsightsCharts")
);

const TABS = [
  { key: "water", label: "Water Intake", icon: Droplets },
  { key: "mood", label: "Mood Journal", icon: Smile },
  { key: "sleep", label: "Sleep", icon: Moon },
  { key: "breathing", label: "Breathing", icon: Wind },
  { key: "insights", label: "Insights", icon: BarChart3 },
];

export function WellnessPage() {
  const { user } = useAuth();
  const { reducedMotion } = useTheme();
  const transition = getPageTransition(reducedMotion);

  const userTimezone = user?.preferences?.timezone || "UTC";
  const weekStartDay = user?.preferences?.week_start_day || "monday";
  const timeFormat = user?.preferences?.time_format || "12h";
  const todayKey = useMemo(() => getTodayInTimeZone(userTimezone), [userTimezone]);

  const [activeTab, setActiveTab] = useState("water");
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (!tab) return;
    const valid = TABS.some((t) => t.key === tab);
    if (!valid) return;
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.delete("tab");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [days, setDays] = useState(7);
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [error, setError] = useState("");

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    setError("");
    try {
      const data = await wellnessApi.getSummary({ date: todayKey, days });
      setSummary(data);
    } catch (err) {
      setError(err.message || "Unable to load wellness summary.");
    } finally {
      setLoadingSummary(false);
    }
  }, [todayKey, days]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (user?.id) {
        try {
          await migrateLegacyWaterForUser(user.id, wellnessApi);
        } catch {
          // Non-fatal: legacy keys remain in localStorage for safe retry
        }
      }
      if (active) {
        await loadSummary();
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [user?.id, loadSummary]);

  const todayMoodMeta = summary?.today_mood
    ? MOOD_MAP[summary.today_mood.mood_level]
    : null;

  return (
    <motion.div {...transition} className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink">
          Wellness Corner
        </h1>
        <p className="text-sm text-ink-secondary">
          Gentle hydration, private mood reflections, and guided breathing in {userTimezone}.
        </p>
      </div>

      {/* Overview Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card padding="compact">
          <p className="text-xs font-medium text-ink-muted">Today&apos;s Hydration</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {loadingSummary && !summary
              ? "—"
              : `${summary?.today_water_ml ?? 0} / ${summary?.daily_water_goal_ml ?? 2000} ml`}
          </p>
        </Card>
        <Card padding="compact">
          <p className="text-xs font-medium text-ink-muted">Today&apos;s Mood</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {todayMoodMeta ? todayMoodMeta.label : "Not logged"}
          </p>
        </Card>
        <Card padding="compact">
          <p className="text-xs font-medium text-ink-muted">Today&apos;s Mindfulness</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary?.today_mindfulness_minutes ?? 0} min
          </p>
        </Card>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Wellness sections"
        className="flex flex-wrap gap-2"
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          const currentIdx = TABS.findIndex((t) => t.key === activeTab);
          const nextIdx =
            e.key === "ArrowRight"
              ? (currentIdx + 1) % TABS.length
              : (currentIdx - 1 + TABS.length) % TABS.length;
          setActiveTab(TABS[nextIdx].key);
        }}
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`wellness-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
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

      {activeTab === "water" && (
        <WaterTrackerPanel
          selectedDate={selectedDate}
          onDateChange={setSelectedDate}
          userTimezone={userTimezone}
          timeFormat={timeFormat}
          onDataChanged={loadSummary}
        />
      )}

      {activeTab === "mood" && (
        <MoodJournalPanel
          selectedDate={selectedDate}
          onDateChange={setSelectedDate}
          weekStartDay={weekStartDay}
          onDataChanged={loadSummary}
        />
      )}

      {activeTab === "sleep" && (
        <SleepTrackerPanel
          todayKey={todayKey}
          userTimezone={userTimezone}
          timeFormat={timeFormat}
        />
      )}

      {activeTab === "breathing" && (
        <BreathingPlayer
          userTimezone={userTimezone}
          timeFormat={timeFormat}
          onDataChanged={loadSummary}
        />
      )}

      {activeTab === "insights" && (
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          <LazyWellnessInsightsCharts
            summary={summary}
            days={days}
            onChangeDays={setDays}
          />
        </Suspense>
      )}
    </motion.div>
  );
}

export default WellnessPage;
