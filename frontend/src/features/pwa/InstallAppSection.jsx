import { CheckCircle2, Download, Smartphone } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { usePwaInstall } from "./usePwaInstall";

export function InstallAppSection() {
  const {
    canInstall,
    isInstalled,
    isIos,
    isSafari,
    installOutcome,
    triggerInstall,
  } = usePwaInstall();

  return (
    <Card id="install-app-section" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-secondary text-accent">
            <Smartphone className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Install App</h2>
            <p className="text-xs text-ink-secondary">
              Add Softhour Planner to your device for a calm, standalone window.
            </p>
          </div>
        </div>

        {isInstalled && (
          <Badge variant="sage">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Installed</span>
          </Badge>
        )}
      </div>

      {isInstalled ? (
        <p className="rounded-md border border-border-soft bg-surface-muted px-4 py-3 text-xs text-ink-secondary">
          Softhour Planner is currently running in standalone app mode on this device.
        </p>
      ) : canInstall ? (
        <div className="flex flex-col justify-between gap-3 rounded-md border border-border-soft bg-surface-muted px-4 py-3 sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">Ready to install</p>
            <p className="text-xs text-ink-secondary">
              Install Softhour Planner as a desktop or mobile web app. Your account data stays
              online-only and is never stored in offline caches.
            </p>
          </div>
          <Button
            type="button"
            onClick={triggerInstall}
            className="shrink-0 self-start sm:self-auto"
          >
            <Download className="h-4 w-4" />
            <span>Install Softhour Planner</span>
          </Button>
        </div>
      ) : isIos ? (
        <div className="space-y-1.5 rounded-md border border-border-soft bg-surface-muted px-4 py-3 text-xs text-ink-secondary">
          <p className="font-medium text-ink">Install on iPhone or iPad (Safari)</p>
          <p>
            Tap the <strong className="text-ink">Share</strong> button in Safari&apos;s toolbar,
            then choose <strong className="text-ink">Add to Home Screen</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5 rounded-md border border-border-soft bg-surface-muted px-4 py-3 text-xs text-ink-secondary">
          <p className="font-medium text-ink">
            {isSafari ? "Install in Safari" : "Browser installation"}
          </p>
          <p>
            {isSafari
              ? "In Safari on macOS, use File → Add to Dock to launch Softhour Planner as a standalone app."
              : "Automatic install prompting is not currently available in this browser session. In supported Chromium browsers (Edge or Chrome), you can also use the install icon in the address bar."}
          </p>
        </div>
      )}

      {installOutcome === "dismissed" && !isInstalled && (
        <p className="text-xs text-ink-muted">
          Installation was dismissed. You can install Softhour Planner anytime from this section.
        </p>
      )}
    </Card>
  );
}
