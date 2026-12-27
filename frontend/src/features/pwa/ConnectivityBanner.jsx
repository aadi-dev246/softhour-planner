import { Wifi, WifiOff } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useOnlineStatus } from "./useOnlineStatus";

export function ConnectivityBanner() {
  const { reducedMotion } = useTheme();
  const { isOnline, justReconnected } = useOnlineStatus();

  const showOffline = !isOnline;
  const showReconnected = isOnline && justReconnected;

  return (
    <div role="status" aria-live="polite" className="w-full">
      {showOffline && (
        <div
          className={`mb-4 flex items-center gap-2.5 rounded-md border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs font-medium text-ink sm:text-sm ${
            reducedMotion ? "" : "transition-opacity duration-150"
          }`}
        >
          <WifiOff className="h-4 w-4 shrink-0 text-warning" strokeWidth={1.75} />
          <span>You&apos;re offline. Your saved data is unavailable until you reconnect.</span>
        </div>
      )}

      {showReconnected && (
        <div
          className={`mb-4 flex items-center gap-2.5 rounded-md border border-success/40 bg-success/10 px-4 py-2.5 text-xs font-medium text-ink sm:text-sm ${
            reducedMotion ? "" : "transition-opacity duration-150"
          }`}
        >
          <Wifi className="h-4 w-4 shrink-0 text-success" strokeWidth={1.75} />
          <span>You&apos;re back online.</span>
        </div>
      )}
    </div>
  );
}
