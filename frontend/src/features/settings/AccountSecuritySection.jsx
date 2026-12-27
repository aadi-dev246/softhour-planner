import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, KeyRound, Laptop, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Skeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { authApi } from "../../lib/apiClient";
import { formatSessionTimestamp, validatePasswordForm } from "./accountSecurityHelpers";

export function AccountSecuritySection() {
  const navigate = useNavigate();
  const { clearSession } = useAuth();
  const { addToast } = useToast();

  // Password form state (never persisted to storage)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeCurrentSession, setRevokeCurrentSession] = useState(false);

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  // Active sessions state
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const [confirmRevokeSession, setConfirmRevokeSession] = useState(null);
  const [revokingBusy, setRevokingBusy] = useState(false);
  const [revokeError, setRevokeError] = useState("");

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError("");
    try {
      const data = await authApi.listSessions();
      setSessions(data?.sessions || []);
    } catch (err) {
      setSessionsError(err.message || "Unable to load active sessions.");
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (changingPassword) return;
    setPasswordError("");
    setPasswordSuccess("");

    const validationError = validatePasswordForm({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (validationError) {
      setPasswordError(validationError);
      return;
    }

    setChangingPassword(true);
    try {
      const res = await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        revoke_current_session: revokeCurrentSession,
      });

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      if (revokeCurrentSession || res?.current_session_preserved === false) {
        addToast({
          title: "Password updated",
          description: "All active sessions were signed out. Please log in again.",
          variant: "success",
        });
        clearSession();
        navigate("/login", { replace: true });
        return;
      }

      const revokedCount = res?.revoked_sessions_count ?? 0;
      setPasswordSuccess(
        revokedCount > 0
          ? `Password updated. ${revokedCount} other active ${revokedCount === 1 ? "session was" : "sessions were"} revoked while your current session remains active.`
          : "Password updated. Your current session remains active and any other sessions were revoked."
      );
      addToast({
        title: "Password updated",
        description: "Other active sessions have been revoked.",
        variant: "success",
      });
      await loadSessions();
    } catch (err) {
      setPasswordError(err.message || "Unable to update password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!confirmRevokeSession || revokingBusy) return;
    setRevokingBusy(true);
    setRevokeError("");
    const target = confirmRevokeSession;

    try {
      await authApi.revokeSession(target.id);
      setConfirmRevokeSession(null);

      if (target.is_current) {
        addToast({
          title: "Current session revoked",
          description: "You have been signed out on this device.",
          variant: "info",
        });
        clearSession();
        navigate("/login", { replace: true });
        return;
      }

      addToast({
        title: "Session revoked",
        description: "That device will need to sign in again.",
        variant: "success",
      });
      await loadSessions();
    } catch (err) {
      setRevokeError(err.message || "Unable to revoke session.");
    } finally {
      setRevokingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Change Password */}
      <Card className="space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-secondary text-accent">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Account Security — Change Password
            </h2>
            <p className="text-xs text-ink-muted">
              Updating your password revokes other active sessions automatically.
            </p>
          </div>
        </div>

        {passwordError && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {passwordError}
          </div>
        )}

        {passwordSuccess && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-accent/30 bg-accent-secondary/50 px-4 py-3 text-sm text-ink"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
            <span>{passwordSuccess}</span>
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="security-current-password" className="text-sm font-medium text-ink">
                Current Password
              </label>
              <div className="relative">
                <input
                  id="security-current-password"
                  type={showCurrent ? "text" : "password"}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-md border border-border-soft bg-surface px-3.5 py-2 pr-10 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((prev) => !prev)}
                  aria-label={showCurrent ? "Hide current password" : "Show current password"}
                  className="absolute inset-y-0 right-2 flex items-center px-1 text-ink-muted hover:text-ink"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="security-new-password" className="text-sm font-medium text-ink">
                New Password
              </label>
              <div className="relative">
                <input
                  id="security-new-password"
                  type={showNew ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-md border border-border-soft bg-surface px-3.5 py-2 pr-10 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label={showNew ? "Hide new password" : "Show new password"}
                  className="absolute inset-y-0 right-2 flex items-center px-1 text-ink-muted hover:text-ink"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <span className="text-[11px] text-ink-muted">
                At least 8 characters with a letter and a number.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="security-confirm-password" className="text-sm font-medium text-ink">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  id="security-confirm-password"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-md border border-border-soft bg-surface px-3.5 py-2 pr-10 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                  className="absolute inset-y-0 right-2 flex items-center px-1 text-ink-muted hover:text-ink"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border border-border-soft bg-surface-muted px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">
                Also sign out this current session
              </p>
              <p className="text-xs text-ink-muted">
                Leave unchecked to stay signed in on this browser while revoking all other devices.
              </p>
            </div>
            <input
              id="security-revoke-current"
              type="checkbox"
              checked={revokeCurrentSession}
              onChange={(e) => setRevokeCurrentSession(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-accent"
            />
          </label>

          <div className="flex justify-end">
            <Button type="submit" disabled={changingPassword}>
              {changingPassword ? "Updating password..." : "Update Password"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Active Sessions */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-secondary text-accent">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Active Sessions
              </h2>
              <p className="text-xs text-ink-muted">
                Manage browsers and devices currently signed in to your account.
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={loadSessions}
            disabled={sessionsLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${sessionsLoading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>

        {revokeError && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {revokeError}
          </div>
        )}

        {sessionsLoading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : sessionsError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            <span>{sessionsError}</span>
            <Button variant="secondary" size="sm" onClick={loadSessions}>
              Retry
            </Button>
          </div>
        ) : sessions.length === 0 ? (
          <p className="rounded-md bg-surface-muted/60 px-4 py-4 text-sm text-ink-muted">
            No active refresh sessions found for this account.
          </p>
        ) : (
          <div className="space-y-2.5">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-soft bg-surface px-4 py-3"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-ink">
                        Session #{session.id}
                      </span>
                      {session.is_current && (
                        <Badge variant="sage">Current session</Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Created: {formatSessionTimestamp(session.created_at)} · Expires:{" "}
                      {formatSessionTimestamp(session.expires_at)}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Last used:{" "}
                      {session.last_used_at
                        ? formatSessionTimestamp(session.last_used_at)
                        : "Initial login"}
                    </p>
                  </div>
                </div>

                <Button
                  variant={session.is_current ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => {
                    setRevokeError("");
                    setConfirmRevokeSession(session);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{session.is_current ? "Sign Out" : "Revoke"}</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        isOpen={Boolean(confirmRevokeSession)}
        onClose={() => !revokingBusy && setConfirmRevokeSession(null)}
        onConfirm={handleConfirmRevoke}
        busy={revokingBusy}
        title={
          confirmRevokeSession?.is_current
            ? "Sign out this current session?"
            : "Revoke active session?"
        }
        description={
          confirmRevokeSession?.is_current
            ? "You will be signed out immediately and redirected to the login page."
            : "This device will be signed out and must authenticate again to access your account."
        }
        confirmLabel={confirmRevokeSession?.is_current ? "Sign Out" : "Revoke Session"}
      />
    </div>
  );
}
