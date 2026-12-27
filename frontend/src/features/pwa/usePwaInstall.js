import { useCallback, useEffect, useMemo, useState } from "react";

export function detectInstallEnvironment({
  userAgent = "",
  displayModeStandalone = false,
  navigatorStandalone = false,
} = {}) {
  const ua = String(userAgent || "").toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isSafari = isIos || (/safari/.test(ua) && !/chrome|crios|edg|fxios|android/.test(ua));
  const isStandalone = Boolean(displayModeStandalone || navigatorStandalone);
  return { isStandalone, isIos, isSafari };
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installOutcome, setInstallOutcome] = useState("");
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === "undefined") return false;
    const displayStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ?? false;
    const navStandalone = window.navigator?.standalone === true;
    return displayStandalone || navStandalone;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setInstallOutcome("installed");
    };

    const mediaQuery = window.matchMedia?.("(display-mode: standalone)");
    const handleDisplayModeChange = (e) => {
      if (e.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    mediaQuery?.addEventListener?.("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery?.removeEventListener?.("change", handleDisplayModeChange);
    };
  }, []);

  const env = useMemo(() => {
    if (typeof window === "undefined") {
      return detectInstallEnvironment();
    }
    return detectInstallEnvironment({
      userAgent: window.navigator?.userAgent || "",
      displayModeStandalone: isInstalled,
      navigatorStandalone: window.navigator?.standalone === true,
    });
  }, [isInstalled]);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt || typeof deferredPrompt.prompt !== "function") {
      return null;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    const outcome = choice?.outcome || "dismissed";
    setInstallOutcome(outcome);
    if (outcome === "accepted") {
      setDeferredPrompt(null);
    }
    return outcome;
  }, [deferredPrompt]);

  return {
    canInstall: Boolean(deferredPrompt) && !env.isStandalone,
    isInstalled: env.isStandalone,
    isIos: env.isIos,
    isSafari: env.isSafari,
    installOutcome,
    triggerInstall,
  };
}
