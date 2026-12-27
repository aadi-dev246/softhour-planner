import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { useTheme } from "../../context/ThemeContext";
import { hasActiveFormEditing, pwaUpdateStore, trackFormActivity } from "./pwaUpdateStore";

export function PwaUpdateBanner() {
  const { reducedMotion } = useTheme();
  const [updateState, setUpdateState] = useState(() => pwaUpdateStore.getState());

  useEffect(() => {
    const unsub = pwaUpdateStore.subscribe(setUpdateState);
    const untrack = trackFormActivity();
    return () => {
      unsub();
      untrack();
    };
  }, []);

  if (!updateState.needRefresh || updateState.dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mb-4 flex flex-col justify-between gap-3 rounded-md border border-accent/40 bg-surface px-4 py-3 shadow-card sm:flex-row sm:items-center ${
        reducedMotion ? "" : "transition-opacity duration-150"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
        <div>
          <p className="text-sm font-medium text-ink">
            A new version of Softhour Planner is ready.
          </p>
          {updateState.deferredMessage ? (
            <p className="text-xs text-warning">{updateState.deferredMessage}</p>
          ) : (
            <p className="text-xs text-ink-secondary">
              Update when you are ready to load the latest improvements.
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={updateState.updating}
          onClick={() => pwaUpdateStore.dismiss()}
        >
          Later
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={updateState.updating}
          onClick={() =>
            pwaUpdateStore.applyUpdate({ isEditingForm: hasActiveFormEditing() })
          }
        >
          {updateState.updating ? "Updating..." : "Update now"}
        </Button>
      </div>
    </div>
  );
}
