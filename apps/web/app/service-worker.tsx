"use client";

import { useEffect } from "react";

// V06-17 · Enregistre le service worker de l'application (app/sw.ts, servi à /serwist/sw.js) : l'installation sur le
// téléphone, la consultation hors ligne de l'accueil et des messages, les notifications (V06-18).
// Pas en développement : une page gardée en cache y cacherait les changements du code.
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/serwist/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => undefined);
  }, []);
  return null;
}
