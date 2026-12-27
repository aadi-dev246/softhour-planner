export function createPwaUpdateStore() {
  let state = {
    needRefresh: false,
    dismissed: false,
    updating: false,
    deferredMessage: "",
  };
  let updateCallback = null;
  const listeners = new Set();

  const notify = () => {
    for (const listener of listeners) {
      listener(state);
    }
  };

  return {
    getState() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    markNeedRefresh(updateFn) {
      if (typeof updateFn === "function") {
        updateCallback = updateFn;
      }
      if (state.needRefresh && !state.dismissed) {
        return;
      }
      state = {
        ...state,
        needRefresh: true,
        dismissed: false,
        updating: false,
        deferredMessage: "",
      };
      notify();
    },
    dismiss() {
      if (!state.needRefresh || state.dismissed) return;
      state = {
        ...state,
        dismissed: true,
        deferredMessage: "",
      };
      notify();
    },
    async applyUpdate({ isEditingForm = false } = {}) {
      if (!state.needRefresh || state.updating) return false;
      if (isEditingForm) {
        state = {
          ...state,
          deferredMessage:
            "Finish saving or closing your form, then tap Update now to reload safely.",
        };
        notify();
        return false;
      }
      state = {
        ...state,
        updating: true,
        deferredMessage: "",
      };
      notify();
      try {
        if (typeof updateCallback === "function") {
          await updateCallback(true);
        }
        return true;
      } catch {
        state = {
          ...state,
          updating: false,
        };
        notify();
        return false;
      }
    },
    reset() {
      updateCallback = null;
      state = {
        needRefresh: false,
        dismissed: false,
        updating: false,
        deferredMessage: "",
      };
      notify();
    },
  };
}

export const pwaUpdateStore = createPwaUpdateStore();

const dirtyForms = new Set();

export function trackFormActivity() {
  if (typeof document === "undefined") return () => {};
  const handleInput = (e) => {
    const form = e.target?.closest?.("form");
    if (form) {
      dirtyForms.add(form);
    }
  };
  const handleClear = (e) => {
    const form = e.target?.closest?.("form") || e.target;
    if (form) {
      dirtyForms.delete(form);
    }
  };
  document.addEventListener("input", handleInput, true);
  document.addEventListener("change", handleInput, true);
  document.addEventListener("submit", handleClear, true);
  document.addEventListener("reset", handleClear, true);
  return () => {
    document.removeEventListener("input", handleInput, true);
    document.removeEventListener("change", handleInput, true);
    document.removeEventListener("submit", handleClear, true);
    document.removeEventListener("reset", handleClear, true);
    dirtyForms.clear();
  };
}

export function hasActiveFormEditing() {
  if (typeof document === "undefined") return false;
  const openModalForm = document.querySelector('[role="dialog"][aria-modal="true"] form');
  if (openModalForm) return true;
  for (const form of Array.from(dirtyForms)) {
    if (!form.isConnected) {
      dirtyForms.delete(form);
    } else {
      return true;
    }
  }
  const active = document.activeElement;
  if (!active || typeof active.tagName !== "string") return false;
  const tag = active.tagName.toLowerCase();
  if ((tag === "input" || tag === "textarea" || tag === "select") && active.closest("form")) {
    return true;
  }
  return false;
}
