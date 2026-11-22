"use client";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import {
  activeOfflineScope,
  clearOfflineCheckin,
  clearOfflineDirectories,
  lockOfflineCheckin,
  pendingOfflineCount,
  offlineMarker,
  OFFLINE_SCOPE,
  OFFLINE_CHANGED,
} from "../../../lib/offline/checkin-store";

export function OfflinePrivacy({
  scope,
  sessionId,
  enabled,
}: {
  scope: string;
  sessionId: string;
  enabled: boolean;
}) {
  const t = useTranslations("admin.offlineCheckin");
  useEffect(() => {
    let active = true;
    const marker = offlineMarker(scope, sessionId);
    const initialise = async () => {
      try {
        const previous = activeOfflineScope();
        if (previous && previous !== marker) {
          if (previous.split(":").slice(0, 2).join(":") !== scope.split(":").slice(0, 2).join(":"))
            await clearOfflineCheckin();
          else await clearOfflineDirectories();
        }
        if (!enabled) {
          await lockOfflineCheckin();
          return;
        }
        if (active) {
          localStorage.setItem(OFFLINE_SCOPE, marker);
          window.dispatchEvent(new Event(OFFLINE_CHANGED));
        }
      } catch {
        /* Le pointage en ligne reste disponible si le stockage local est refusé. */
      }
    };
    void initialise();
    const onStorage = (event: StorageEvent) => {
      if (event.key === OFFLINE_SCOPE) window.dispatchEvent(new Event(OFFLINE_CHANGED));
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const path = new URL(form.action, window.location.href).pathname;
      if (path !== "/auth/deconnexion" && path !== "/admin/eglise-active") return;
      event.preventDefault();
      void (async () => {
        try {
          if (path === "/auth/deconnexion") {
            if ((await pendingOfflineCount()) && !window.confirm(t("discardWarning"))) return;
            await clearOfflineCheckin();
          } else {
            localStorage.removeItem(OFFLINE_SCOPE);
            window.dispatchEvent(new Event(OFFLINE_CHANGED));
            await clearOfflineDirectories();
          }
        } catch {
          /* Ne jamais empêcher une déconnexion parce qu’IndexedDB est indisponible. */
        }
        form.submit();
      })();
    };
    window.addEventListener("storage", onStorage);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, [scope, sessionId, enabled, t]);
  return null;
}
