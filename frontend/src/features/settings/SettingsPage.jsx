import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Moon, Sun } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Skeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { getPageTransition } from "../../lib/motion";
import { AccountSecuritySection } from "./AccountSecuritySection";
import { DataExportSection } from "./DataExportSection";
import { InstallAppSection } from "../pwa/InstallAppSection";
import { usersApi } from "./usersApi";

const AVATAR_OPTIONS = [
  { key: "sprout", label: "Sprout" },
  { key: "leaf", label: "Sage Leaf" },
  { key: "lavender", label: "Lavender" },
  { key: "fern", label: "Moonlight Fern" },
  { key: "acorn", label: "Oak Acorn" },
  { key: "daisy", label: "Meadow Daisy" },
];

const FALLBACK_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
];

function getTimezoneOptions() {
  try {
    if (typeof Intl.supportedValuesOf === "function") {
      const zones = Intl.supportedValuesOf("timeZone");
      if (zones.length > 0) {
        return zones.includes("UTC") ? zones : ["UTC", ...zones];
      }
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_TIMEZONES;
}

export function SettingsPage() {
  const { setTheme, setReducedMotion, reducedMotion } = useTheme();
  const { setUserFromProfile, setPreferencesOnUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const transition = getPageTransition(reducedMotion);
  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarKey, setAvatarKey] = useState("sprout");

  const [themePref, setThemePref] = useState("light");
  const [weekStartDay, setWeekStartDay] = useState("monday");
  const [timeFormat, setTimeFormat] = useState("12h");
  const [timezone, setTimezone] = useState("UTC");
  const [reducedMotionPref, setReducedMotionPref] = useState(false);
  const [waterGoalMl, setWaterGoalMl] = useState(2000);
  const [preferredCurrency, setPreferredCurrency] = useState("INR");
  const [showBudgetOnDashboard, setShowBudgetOnDashboard] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!loading && location.hash === "#export") {
      const el = document.getElementById("export-my-data-section");
      el?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      navigate(`${location.pathname}${location.search}`, { replace: true });
    }
  }, [loading, location.hash, location.pathname, location.search, navigate, reducedMotion]);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      setLoading(true);
      setLoadError("");
      try {
        const me = await usersApi.getMe();
        if (!active) return;
        setUserFromProfile(me);
        setEmail(me.email || "");
        setDisplayName(me.display_name || "");
        setAvatarKey(me.avatar_key || "sprout");

        if (me.preferences) {
          setThemePref(me.preferences.theme || "light");
          setWeekStartDay(me.preferences.week_start_day || "monday");
          setTimeFormat(me.preferences.time_format || "12h");
          setTimezone(me.preferences.timezone || "UTC");
          setReducedMotionPref(Boolean(me.preferences.reduced_motion));
          setWaterGoalMl(me.preferences.daily_water_goal_ml ?? 2000);
          setPreferredCurrency(me.preferences.preferred_currency || "INR");
          setShowBudgetOnDashboard(Boolean(me.preferences.show_budget_on_dashboard));
        }
      } catch (err) {
        if (active) {
          setLoadError(err.message || "Unable to load your settings.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [setUserFromProfile]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setStatusMessage("");
    setErrorMessage("");
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setErrorMessage("Display name must be at least 2 characters.");
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await usersApi.updateProfile({
        display_name: trimmed,
        avatar_key: avatarKey,
      });
      setUserFromProfile(updated);
      setStatusMessage("Profile updated.");
    } catch (err) {
      setErrorMessage(err.message || "Failed to update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setStatusMessage("");
    setErrorMessage("");

    const parsedWater = Number(waterGoalMl);
    if (!Number.isInteger(parsedWater) || parsedWater < 250 || parsedWater > 10000) {
      setErrorMessage("Daily water goal must be between 250 ml and 10,000 ml.");
      return;
    }

    setSavingPrefs(true);
    try {
      const updatedPrefs = await usersApi.updatePreferences({
        theme: themePref,
        week_start_day: weekStartDay,
        time_format: timeFormat,
        timezone,
        reduced_motion: reducedMotionPref,
        daily_water_goal_ml: parsedWater,
        preferred_currency: preferredCurrency,
        show_budget_on_dashboard: showBudgetOnDashboard,
      });
      setPreferencesOnUser(updatedPrefs);
      setTheme(updatedPrefs.theme);
      setReducedMotion(updatedPrefs.reduced_motion);
      setStatusMessage("Preferences saved.");
    } catch (err) {
      setErrorMessage(err.message || "Failed to save preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleThemeSelect = (nextTheme) => {
    setThemePref(nextTheme);
    setTheme(nextTheme);
  };

  const handleReducedMotionToggle = (checked) => {
    setReducedMotionPref(checked);
    setReducedMotion(checked);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-40" />
        <Card className="space-y-4">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      </div>
    );
  }

  return (
    <motion.div {...transition} className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink">Settings</h1>
        <p className="text-sm text-ink-secondary">
          Manage your profile, theme, and personal planner preferences.
        </p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {loadError}
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div role="status" className="flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Profile Card */}
      <Card>
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Profile</h2>
            <p className="text-sm text-ink-secondary">
              Your display name and botanical workspace badge.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="settings-display-name"
              label="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={100}
              required
            />

            <Input
              id="settings-email"
              label="Email (Account Identifier)"
              value={email}
              disabled
              readOnly
              className="cursor-not-allowed opacity-70"
            />
          </div>

          <Select
            id="settings-avatar"
            label="Botanical Avatar"
            value={avatarKey}
            onChange={(e) => setAvatarKey(e.target.value)}
          >
            {AVATAR_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </Select>

          <div className="flex justify-end">
            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? "Saving profile..." : "Save Profile"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Appearance & Preferences Card */}
      <Card>
        <form onSubmit={handleSavePreferences} className="space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Appearance &amp; Preferences
            </h2>
            <p className="text-sm text-ink-secondary">
              Choose your theme, timezone, and daily schedule defaults.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleThemeSelect("light")}
              className={`flex items-center gap-3 rounded-md border p-4 text-left transition-colors ${
                themePref === "light"
                  ? "border-accent bg-accent-secondary/50"
                  : "border-border-soft bg-surface-muted hover:border-accent/50"
              }`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4DDD0] bg-[#F9F6F0] text-[#6B8E76]">
                <Sun className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <p className="font-medium text-ink">Cozy Meadow</p>
                <p className="text-xs text-ink-muted">Warm cream &amp; sage light theme</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleThemeSelect("dark")}
              className={`flex items-center gap-3 rounded-md border p-4 text-left transition-colors ${
                themePref === "dark"
                  ? "border-accent bg-accent-secondary/50"
                  : "border-border-soft bg-surface-muted hover:border-accent/50"
              }`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#372E47] bg-[#1A1523] text-[#7FA38A]">
                <Moon className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <p className="font-medium text-ink">Twilight Plum</p>
                <p className="text-xs text-ink-muted">Deep plum &amp; lavender dark theme</p>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              id="settings-week-start"
              label="Week Starts On"
              value={weekStartDay}
              onChange={(e) => setWeekStartDay(e.target.value)}
            >
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
            </Select>

            <Select
              id="settings-time-format"
              label="Time Format"
              value={timeFormat}
              onChange={(e) => setTimeFormat(e.target.value)}
            >
              <option value="12h">12-hour (AM/PM)</option>
              <option value="24h">24-hour</option>
            </Select>

            <Select
              id="settings-timezone"
              label="IANA Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>

            <Input
              id="settings-water-goal"
              label="Daily Water Goal (ml)"
              type="number"
              min={250}
              max={10000}
              step={50}
              value={waterGoalMl}
              onChange={(e) => setWaterGoalMl(e.target.value)}
            />

            <div className="space-y-1">
              <Select
                id="settings-preferred-currency"
                label="Budget Currency"
                value={preferredCurrency}
                onChange={(e) => setPreferredCurrency(e.target.value)}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </Select>
              <p className="text-[11px] text-ink-muted">
                Currency cannot be changed once transactions, budgets, or savings goals exist; no FX conversion is performed.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-md border border-border-soft bg-surface-muted px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">Reduced Motion</p>
              <p className="text-xs text-ink-muted">
                Minimize page transitions and animated particle effects.
              </p>
            </div>
            <input
              type="checkbox"
              checked={reducedMotionPref}
              onChange={(e) => handleReducedMotionToggle(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-border-soft bg-surface-muted px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">
                Show Budget Overview on Home Dashboard
              </p>
              <p className="text-xs text-ink-muted">
                Your financial summary appears on the Home Dashboard only when you enable
                this option. Your transactions and notes are not displayed.
              </p>
            </div>
            <input
              id="settings-show-budget-dashboard"
              type="checkbox"
              checked={showBudgetOnDashboard}
              onChange={(e) => setShowBudgetOnDashboard(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-accent"
            />
          </label>

          <div className="flex justify-end">
            <Button type="submit" disabled={savingPrefs}>
              {savingPrefs ? "Saving preferences..." : "Save Preferences"}
            </Button>
          </div>
        </form>
      </Card>

      <AccountSecuritySection />

      <DataExportSection />

      <InstallAppSection />
    </motion.div>
  );
}
