import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Lock, Moon, Pencil, RefreshCw, Star, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Input } from "../../../components/ui/Input";
import { Select } from "../../../components/ui/Select";
import { Skeleton } from "../../../components/ui/Skeleton";
import { useToast } from "../../../context/ToastContext";
import { formatTimeInZone } from "../../../lib/dateUtils";
import { wellnessApi } from "../api/wellnessApi";
import {
  buildDefaultSleepFormState,
  formatSleepDuration,
  validateAndBuildSleepPayload,
} from "../utils/sleepHelpers";

const LazySleepTrendChart = lazy(() => import("./SleepTrendChart"));

export function SleepTrackerPanel({ todayKey, userTimezone, timeFormat }) {
  const { addToast } = useToast();

  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editingLog, setEditingLog] = useState(null);
  const [formState, setFormState] = useState(() =>
    buildDefaultSleepFormState({ todayKey, userTimezone })
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [lastSavedDuration, setLastSavedDuration] = useState(null);

  const [deletingLog, setDeletingLog] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const requestSeqRef = useRef(0);

  const loadSleepData = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError("");
    try {
      const [historyRes, summaryRes] = await Promise.all([
        wellnessApi.listSleep({ days: 14 }),
        wellnessApi.getSleepSummary({ date: todayKey, days: 7 }),
      ]);
      if (seq !== requestSeqRef.current) return;
      setLogs(historyRes?.logs || []);
      setSummary(summaryRes || null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err.message || "Unable to load sleep records.");
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [todayKey]);

  useEffect(() => {
    loadSleepData();
  }, [loadSleepData]);

  const resetForm = (nextEditing = null) => {
    setEditingLog(nextEditing);
    setFormState(
      buildDefaultSleepFormState({
        todayKey,
        editingLog: nextEditing,
        userTimezone,
      })
    );
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError("");

    const parsed = validateAndBuildSleepPayload(formState);
    if (parsed.error) {
      setFormError(parsed.error);
      return;
    }

    setSubmitting(true);
    try {
      let saved;
      if (editingLog) {
        saved = await wellnessApi.updateSleep(editingLog.id, parsed.payload);
        addToast({
          title: "Sleep log updated",
          description: `Recorded ${formatSleepDuration(saved.duration_minutes)}.`,
          variant: "success",
        });
      } else {
        saved = await wellnessApi.createSleep(parsed.payload);
        addToast({
          title: "Sleep log saved",
          description: `Recorded ${formatSleepDuration(saved.duration_minutes)}.`,
          variant: "success",
        });
      }
      setLastSavedDuration(saved.duration_minutes);
      resetForm(null);
      await loadSleepData();
    } catch (err) {
      setFormError(err.message || "Unable to save sleep log.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingLog || deletingBusy) return;
    setDeletingBusy(true);
    try {
      await wellnessApi.deleteSleep(deletingLog.id);
      if (editingLog?.id === deletingLog.id) {
        resetForm(null);
      }
      setDeletingLog(null);
      addToast({
        title: "Sleep log deleted",
        variant: "info",
      });
      await loadSleepData();
    } catch (err) {
      setError(err.message || "Unable to delete sleep log.");
      setDeletingLog(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Sleep Log Form */}
        <Card className="space-y-4 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                {editingLog ? "Edit Sleep Log" : "Log Sleep"}
              </h2>
              <p className="text-xs text-ink-muted">
                Private sleep tracking in {userTimezone}. Duration is calculated by the server.
              </p>
            </div>
            <Badge variant="neutral">
              <Lock className="h-3 w-3" />
              <span>Private</span>
            </Badge>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
            >
              {formError}
            </div>
          )}

          {lastSavedDuration != null && !editingLog && (
            <div
              role="status"
              className="rounded-md border border-accent/30 bg-accent-secondary/45 px-3 py-2 text-xs text-ink"
            >
              Server recorded sleep duration:{" "}
              <strong>{formatSleepDuration(lastSavedDuration)}</strong> ({lastSavedDuration} min)
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <Input
              id="sleep-date"
              label="Sleep Date (Wake-up Date)"
              type="date"
              value={formState.sleepDate}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, sleepDate: e.target.value }))
              }
              required
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                id="sleep-bedtime-date"
                label="Bedtime Date"
                type="date"
                value={formState.bedtimeDate}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, bedtimeDate: e.target.value }))
                }
                required
              />
              <Input
                id="sleep-bedtime-time"
                label="Bedtime"
                type="time"
                value={formState.bedtimeTime}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, bedtimeTime: e.target.value }))
                }
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                id="sleep-wake-date"
                label="Wake-up Date"
                type="date"
                value={formState.wakeDate}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, wakeDate: e.target.value }))
                }
                required
              />
              <Input
                id="sleep-wake-time"
                label="Wake-up Time"
                type="time"
                value={formState.wakeTime}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, wakeTime: e.target.value }))
                }
                required
              />
            </div>

            <Select
              id="sleep-quality"
              label="Sleep Quality (Optional)"
              value={formState.qualityRating}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, qualityRating: e.target.value }))
              }
            >
              <option value="">Not rated</option>
              <option value="1">1 — Very Restless</option>
              <option value="2">2 — Light / Interrupted</option>
              <option value="3">3 — Fair</option>
              <option value="4">4 — Restful</option>
              <option value="5">5 — Deep &amp; Restorative</option>
            </Select>

            {editingLog && (
              <p className="rounded-md bg-surface-muted px-3 py-2 text-xs text-ink-muted">
                Current recorded duration:{" "}
                <strong className="text-ink">
                  {formatSleepDuration(editingLog.duration_minutes)}
                </strong>
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              {editingLog && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => resetForm(null)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
              )}
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? editingLog
                    ? "Saving..."
                    : "Logging..."
                  : editingLog
                    ? "Save Changes"
                    : "Log Sleep"}
              </Button>
            </div>
          </form>
        </Card>

        {/* Sleep History */}
        <Card className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Recent Sleep History
              </h2>
              <p className="text-xs text-ink-muted">
                Last 14 days · Stored privately on your account
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadSleepData}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
          </div>

          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              <span>{error}</span>
              <Button variant="secondary" size="sm" onClick={loadSleepData}>
                Retry
              </Button>
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : logs.length === 0 ? (
            <EmptyState
              icon={Moon}
              title="No sleep logs yet"
              description="Record your bedtime and wake-up time to start tracking your rest."
            />
          ) : (
            <div className="space-y-2.5">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-soft bg-surface px-4 py-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {log.sleep_date}
                      </span>
                      <Badge variant="sage">
                        {formatSleepDuration(log.duration_minutes)}
                      </Badge>
                      {log.quality_rating != null && (
                        <Badge variant="neutral">
                          <Star className="h-3 w-3" />
                          <span>{log.quality_rating}/5</span>
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Bedtime: {formatTimeInZone(log.bedtime_at, userTimezone, timeFormat)} · Wake:{" "}
                      {formatTimeInZone(log.wake_at, userTimezone, timeFormat)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => resetForm(log)}
                      aria-label={`Edit sleep log for ${log.sleep_date}`}
                      className="rounded-sm p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingLog(log)}
                      aria-label={`Delete sleep log for ${log.sleep_date}`}
                      className="rounded-sm p-1.5 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Weekly Sleep Trend Chart */}
      {!loading && (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <LazySleepTrendChart summary={summary} />
        </Suspense>
      )}

      <ConfirmDialog
        isOpen={Boolean(deletingLog)}
        onClose={() => !deletingBusy && setDeletingLog(null)}
        onConfirm={handleConfirmDelete}
        busy={deletingBusy}
        title="Delete sleep log?"
        description={`Remove your sleep record for ${deletingLog?.sleep_date}?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
