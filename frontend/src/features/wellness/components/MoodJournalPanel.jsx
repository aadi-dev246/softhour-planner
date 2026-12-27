import { useCallback, useEffect, useMemo, useState } from "react";
import { Lock, Smile, Trash2 } from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Skeleton } from "../../../components/ui/Skeleton";
import { Textarea } from "../../../components/ui/Textarea";
import { useToast } from "../../../context/ToastContext";
import { formatDateKey } from "../../../lib/dateUtils";
import { wellnessApi } from "../api/wellnessApi";
import {
  EMOTION_TAG_SUGGESTIONS,
  MOOD_LEVELS,
  MOOD_MAP,
  validateJournalNote,
} from "../utils/wellnessHelpers";
import { WellnessHistoryCalendar } from "./WellnessHistoryCalendar";

export function MoodJournalPanel({
  selectedDate,
  onDateChange,
  weekStartDay = "monday",
  onDataChanged,
}) {
  const { addToast } = useToast();

  const [viewMonth, setViewMonth] = useState(() => {
    const [y, m] = selectedDate.split("-").map(Number);
    return { year: y, month: m - 1 };
  });

  const [moodEntries, setMoodEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [moodLevel, setMoodLevel] = useState("good");
  const [tags, setTags] = useState([]);
  const [customTag, setCustomTag] = useState("");
  const [journalNote, setJournalNote] = useState("");
  const [saving, setSaving] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadMonthMoods = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const start = formatDateKey(viewMonth.year, viewMonth.month, 1);
      const lastDay = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
      const end = formatDateKey(viewMonth.year, viewMonth.month, lastDay);
      const rows = await wellnessApi.listMoods({ start, end });
      setMoodEntries(rows || []);
    } catch (err) {
      setError(err.message || "Unable to load mood entries.");
    } finally {
      setLoading(false);
    }
  }, [viewMonth]);

  useEffect(() => {
    loadMonthMoods();
  }, [loadMonthMoods]);

  const moodsByDate = useMemo(
    () => Object.fromEntries(moodEntries.map((m) => [m.log_date, m])),
    [moodEntries]
  );

  const activeEntry = moodsByDate[selectedDate] || null;

  useEffect(() => {
    if (activeEntry) {
      setMoodLevel(activeEntry.mood_level);
      setTags(activeEntry.emotion_tags || []);
      setJournalNote(activeEntry.journal_note || "");
    } else {
      setMoodLevel("good");
      setTags([]);
      setJournalNote("");
    }
  }, [activeEntry, selectedDate]);

  const toggleTag = (tag) => {
    const normalized = tag.trim().toLowerCase();
    if (!normalized) return;
    setTags((prev) => {
      if (prev.includes(normalized)) {
        return prev.filter((t) => t !== normalized);
      }
      if (prev.length >= 10) return prev;
      return [...prev, normalized];
    });
  };

  const handleAddCustomTag = () => {
    const normalized = customTag.trim().toLowerCase();
    if (!normalized || normalized.length > 30) return;
    if (!tags.includes(normalized) && tags.length < 10) {
      setTags((prev) => [...prev, normalized]);
    }
    setCustomTag("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    const noteErr = validateJournalNote(journalNote);
    if (noteErr) {
      setError(noteErr);
      return;
    }

    setSaving(true);
    try {
      await wellnessApi.upsertMood(selectedDate, {
        mood_level: moodLevel,
        emotion_tags: tags,
        journal_note: journalNote.trim() || null,
      });
      addToast({ title: `Mood saved for ${selectedDate}`, tone: "success" });
      await loadMonthMoods();
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Unable to save mood entry.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await wellnessApi.deleteMood(selectedDate);
      setConfirmDeleteOpen(false);
      addToast({ title: `Mood entry for ${selectedDate} deleted`, tone: "neutral" });
      await loadMonthMoods();
      onDataChanged?.();
    } catch (err) {
      setError(err.message || "Unable to delete mood entry.");
    } finally {
      setDeleting(false);
    }
  };

  const handleShiftMonth = (delta) => {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const handleSelectCalendarDate = (dateKey) => {
    onDateChange(dateKey);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-secondary text-accent">
                <Smile className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Daily Mood Journal
                </h2>
                <p className="flex items-center gap-1 text-xs text-ink-muted">
                  <Lock className="h-3 w-3" />
                  <span>Private to your account · {selectedDate}</span>
                </p>
              </div>
            </div>

            {activeEntry && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger">
              {error}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-5">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-ink-secondary">
                How are you feeling?
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {MOOD_LEVELS.map((m) => {
                  const selected = moodLevel === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMoodLevel(m.key)}
                      aria-pressed={selected}
                      className={`rounded-md border px-3 py-2.5 text-center text-xs font-medium transition-colors ${
                        selected
                          ? "border-accent bg-accent text-white"
                          : "border-border-soft bg-surface-muted text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-ink-secondary">
                Emotion Tags (Optional, up to 10)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {EMOTION_TAG_SUGGESTIONS.map((tag) => {
                  const active = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      aria-pressed={active}
                      className={`rounded-full border px-3 py-1 text-xs capitalize transition-colors ${
                        active
                          ? "border-accent bg-accent-secondary text-ink font-medium"
                          : "border-border-soft bg-surface-muted text-ink-muted hover:text-ink"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  aria-label="Add custom emotion tag"
                  placeholder="Add custom tag..."
                  maxLength={30}
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  className="flex-1 rounded-md border border-border-soft bg-surface-muted px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
                <Button type="button" variant="secondary" size="sm" onClick={handleAddCustomTag}>
                  Add Tag
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <Textarea
                id="mood-journal-note"
                label="Private Reflection (Optional)"
                rows={4}
                maxLength={2000}
                placeholder="Write a gentle note about your day..."
                value={journalNote}
                onChange={(e) => setJournalNote(e.target.value)}
              />
              <p className="text-right text-[11px] text-ink-muted">
                {journalNote.length} / 2000
              </p>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving
                  ? "Saving..."
                  : activeEntry
                    ? "Update Mood Entry"
                    : "Save Mood Entry"}
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <div className="space-y-5 lg:col-span-5">
        <WellnessHistoryCalendar
          year={viewMonth.year}
          month={viewMonth.month}
          weekStartDay={weekStartDay}
          selectedDate={selectedDate}
          moodsByDate={moodsByDate}
          onSelectDate={handleSelectCalendarDate}
          onShiftMonth={handleShiftMonth}
        />

        <Card className="space-y-3">
          <h3 className="font-display text-base font-semibold text-ink">
            Recent Journal Entries
          </h3>

          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : moodEntries.length === 0 ? (
            <EmptyState
              icon={Smile}
              title="No mood entries this month"
              description="Select a mood on the left to start your private reflection log."
            />
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {[...moodEntries].reverse().map((entry) => {
                const meta = MOOD_MAP[entry.mood_level] || MOOD_MAP.neutral;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => handleSelectCalendarDate(entry.log_date)}
                    className="w-full rounded-md border border-border-soft bg-surface-muted/40 p-3 text-left transition-colors hover:bg-surface-muted"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink">
                        {entry.log_date}
                      </span>
                      <Badge variant={meta.tone}>{meta.label}</Badge>
                    </div>
                    {entry.journal_note && (
                      <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                        {entry.journal_note}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete Mood Entry"
        message={`Remove your mood entry and private reflection for ${selectedDate}?`}
        loading={deleting}
      />
    </div>
  );
}
