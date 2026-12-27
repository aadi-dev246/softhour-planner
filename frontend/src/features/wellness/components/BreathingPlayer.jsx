import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Pause, Play, Square, Trash2, Wind } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Select } from "../../../components/ui/Select";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import { formatTimeInZone, getTodayInTimeZone } from "../../../lib/dateUtils";
import { wellnessApi } from "../api/wellnessApi";
import {
  BREATHING_PATTERNS,
  formatCountdown,
  getBreathingPhase,
  shouldRecordCompletedSession,
} from "../utils/breathingHelpers";

export function BreathingPlayer({
  userTimezone = "UTC",
  timeFormat = "12h",
  onDataChanged,
}) {
  const { reducedMotion } = useTheme();
  const { addToast } = useToast();

  const [patternKey, setPatternKey] = useState("box_breathing");
  const [durationMinutes, setDurationMinutes] = useState(2);

  const [status, setStatus] = useState("idle"); // idle | running | paused | completed
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [savingSession, setSavingSession] = useState(false);

  const [history, setHistory] = useState({ total_minutes: 0, session_count: 0, sessions: [] });
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState("");

  const totalDurationSeconds = durationMinutes * 60;
  const remainingSeconds = Math.max(0, totalDurationSeconds - elapsedSeconds);
  const phase = getBreathingPhase(patternKey, elapsedSeconds);
  const activePattern = BREATHING_PATTERNS[patternKey] || BREATHING_PATTERNS.box_breathing;

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    setError("");
    try {
      const today = getTodayInTimeZone(userTimezone);
      const d = new Date(`${today}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 6);
      const start = d.toISOString().slice(0, 10);
      const data = await wellnessApi.listBreathing({ start, end: today });
      setHistory(data);
    } catch (err) {
      setError(err.message || "Unable to load breathing history.");
    } finally {
      setLoadingHistory(false);
    }
  }, [userTimezone]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const recordCompletedSession = useCallback(
    async (pattern, durationSecs) => {
      if (!shouldRecordCompletedSession(true, durationSecs)) return;
      setSavingSession(true);
      try {
        await wellnessApi.createBreathing({
          pattern,
          duration_seconds: durationSecs,
        });
        addToast({
          title: "Breathing session complete",
          description: `${Math.round(durationSecs / 60)} min of ${
            BREATHING_PATTERNS[pattern]?.label || pattern
          } recorded.`,
          tone: "success",
        });
        await loadHistory();
        onDataChanged?.();
      } catch (err) {
        setError(err.message || "Unable to save completed session.");
      } finally {
        setSavingSession(false);
      }
    },
    [addToast, loadHistory, onDataChanged]
  );

  useEffect(() => {
    if (status !== "running") return undefined;

    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (next >= totalDurationSeconds) {
          window.clearInterval(timer);
          setStatus("completed");
          recordCompletedSession(patternKey, totalDurationSeconds);
          return totalDurationSeconds;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [status, totalDurationSeconds, patternKey, recordCompletedSession]);

  const handleStart = () => {
    setElapsedSeconds(0);
    setStatus("running");
  };

  const handleStop = () => {
    // Abandoned sessions are never recorded
    setStatus("idle");
    setElapsedSeconds(0);
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await wellnessApi.deleteBreathing(sessionId);
      await loadHistory();
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Unable to remove session.");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="flex flex-col items-center justify-between space-y-6 py-8 text-center lg:col-span-7">
        <div className="w-full max-w-md space-y-3">
          <div className="grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
            <Select
              id="breathing-pattern"
              label="Breathing Pattern"
              value={patternKey}
              disabled={status === "running" || status === "paused"}
              onChange={(e) => setPatternKey(e.target.value)}
            >
              {Object.values(BREATHING_PATTERNS).map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </Select>

            <Select
              id="breathing-duration"
              label="Duration"
              value={durationMinutes}
              disabled={status === "running" || status === "paused"}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            >
              {[1, 2, 3, 5, 7, 10].map((mins) => (
                <option key={mins} value={mins}>
                  {mins} {mins === 1 ? "minute" : "minutes"}
                </option>
              ))}
            </Select>
          </div>
          <p className="text-xs text-ink-secondary">{activePattern.description}</p>
        </div>

        {/* Breathing Orb */}
        <div className="relative flex h-52 w-52 items-center justify-center">
          {reducedMotion ? (
            <div className="flex h-44 w-44 flex-col items-center justify-center rounded-full border-2 border-accent bg-accent-secondary/60 p-4">
              <p className="font-display text-xl font-semibold text-ink">
                {status === "completed"
                  ? "Complete"
                  : status === "idle"
                    ? "Ready"
                    : phase.label}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-accent">
                {formatCountdown(remainingSeconds)}
              </p>
              {status === "running" && (
                <p className="mt-1 text-xs text-ink-secondary">
                  {phase.secondsRemainingInPhase}s
                </p>
              )}
            </div>
          ) : (
            <motion.div
              animate={{
                scale:
                  status === "running"
                    ? phase.scale
                    : status === "completed"
                      ? 1.05
                      : 1,
              }}
              transition={{ duration: 0.9, ease: "easeInOut" }}
              className="flex h-40 w-40 flex-col items-center justify-center rounded-full border-2 border-accent/60 bg-accent-secondary/75 shadow-card"
            >
              <p className="font-display text-lg font-semibold text-ink">
                {status === "completed"
                  ? "Complete"
                  : status === "idle"
                    ? "Ready"
                    : phase.label}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                {formatCountdown(remainingSeconds)}
              </p>
              {status === "running" && (
                <p className="text-xs text-ink-secondary">
                  {phase.secondsRemainingInPhase}s
                </p>
              )}
            </motion.div>
          )}
        </div>

        {status === "completed" && (
          <div className="flex items-center gap-2 rounded-md bg-success/10 px-4 py-2 text-sm text-success">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {savingSession
                ? "Saving your session..."
                : "Session complete. Take a quiet breath before continuing."}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          {(status === "idle" || status === "completed") && (
            <Button onClick={handleStart}>
              <Play className="h-4 w-4" />
              <span>{status === "completed" ? "Start Another" : "Begin Session"}</span>
            </Button>
          )}

          {status === "running" && (
            <>
              <Button variant="secondary" onClick={() => setStatus("paused")}>
                <Pause className="h-4 w-4" />
                <span>Pause</span>
              </Button>
              <Button variant="ghost" onClick={handleStop}>
                <Square className="h-4 w-4" />
                <span>Stop</span>
              </Button>
            </>
          )}

          {status === "paused" && (
            <>
              <Button onClick={() => setStatus("running")}>
                <Play className="h-4 w-4" />
                <span>Resume</span>
              </Button>
              <Button variant="ghost" onClick={handleStop}>
                <Square className="h-4 w-4" />
                <span>Stop</span>
              </Button>
            </>
          )}
        </div>
      </Card>

      <Card className="space-y-4 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-ink">
              7-Day Mindfulness
            </h3>
            <p className="text-xs text-ink-muted">Completed sessions only</p>
          </div>
          <Badge variant="sage">
            {history.total_minutes} min · {history.session_count} sessions
          </Badge>
        </div>

        {error && (
          <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        {loadingHistory ? (
          <Skeleton className="h-36 w-full" />
        ) : history.sessions.length === 0 ? (
          <EmptyState
            icon={Wind}
            title="No sessions recorded this week"
            description="Complete a guided breathing session to build your mindfulness log."
          />
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {history.sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-md border border-border-soft bg-surface-muted/40 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {BREATHING_PATTERNS[s.pattern]?.label || s.pattern} ·{" "}
                    {Math.round(s.duration_seconds / 60)} min
                  </p>
                  <p className="text-ink-muted">
                    {s.local_date} · {formatTimeInZone(s.completed_at, userTimezone, timeFormat)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSession(s.id)}
                  aria-label="Delete breathing session"
                  className="rounded-sm p-1 text-ink-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
