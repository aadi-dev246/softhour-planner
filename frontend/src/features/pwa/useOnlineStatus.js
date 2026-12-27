import { useEffect, useRef, useState } from "react";

export function getInitialOnlineStatus() {
  if (typeof navigator === "undefined" || typeof navigator.onLine !== "boolean") {
    return true;
  }
  return navigator.onLine;
}

export function useOnlineStatus({ reconnectDisplayMs = 3500 } = {}) {
  const [isOnline, setIsOnline] = useState(getInitialOnlineStatus);
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOfflineRef = useRef(!getInitialOnlineStatus());
  const timerRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleOffline = () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      wasOfflineRef.current = true;
      setJustReconnected(false);
      setIsOnline(false);
    };

    const handleOnline = () => {
      const hadBeenOffline = wasOfflineRef.current;
      wasOfflineRef.current = false;
      setIsOnline(true);

      if (hadBeenOffline) {
        setJustReconnected(true);
        if (timerRef.current) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setJustReconnected(false);
          timerRef.current = null;
        }, reconnectDisplayMs);
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [reconnectDisplayMs]);

  return { isOnline, justReconnected };
}
