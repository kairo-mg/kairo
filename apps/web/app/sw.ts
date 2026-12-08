import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  Serwist,
  StaleWhileRevalidate,
  type PrecacheEntry,
  type SerwistGlobalConfig,
} from "serwist";

// V06-17 · Le service worker de l'espace fidèle (décision 7). Construit par app/serwist/[path]/route.ts.
//
// Ce qu'il garde sur le téléphone (cahier : « l'accueil et les messages restent consultables avec une connexion faible »)
//   - l'accueil (verset du jour compris) et les messages : le réseau d'abord ; s'il ne répond pas en 4 secondes, la
//     dernière version gardée. Une semaine au plus ;
//   - les fichiers de l'application (_next/static, noms uniques) et le logo de l'église.
// Ce qu'il ne garde JAMAIS : l'administration, les actions, les données (API), les autres pages. Rien n'est gardé pour
// une personne non connectée (redirection vers la connexion). À la déconnexion, tout est effacé (Clear-Site-Data).
//
// V06-18 · Il affiche aussi les notifications poussées, et ouvre la bonne page quand on les touche.
declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

const PAGES_HORS_LIGNE = /^\/(messages(\/[0-9a-f-]{36})?)?$/;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && request.mode === "navigate" && PAGES_HORS_LIGNE.test(url.pathname),
      handler: new NetworkFirst({
        cacheName: "pages-fidele",
        networkTimeoutSeconds: 4,
        plugins: [
          new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 7 * 24 * 3600 }),
          // Seule une vraie page est gardée : jamais une redirection (vers la connexion) ni une erreur
          {
            cacheWillUpdate: async ({ response }) =>
              response.status === 200 && !response.redirected ? response : null,
          },
        ],
      }),
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({
        cacheName: "fichiers-application",
        plugins: [new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 30 * 24 * 3600 })],
      }),
    },
    {
      matcher: ({ url }) => url.pathname.includes("/storage/v1/object/public/branding/"),
      handler: new StaleWhileRevalidate({
        cacheName: "logo-eglise",
        plugins: [new ExpirationPlugin({ maxEntries: 10 })],
      }),
    },
  ],
});
serwist.addEventListeners();

// Le contenu poussé par lib/push/file.ts : { title, body, url, tag }. Une adresse qui ne commence pas par « / » (une
// autre origine) est ignorée : la notification n'ouvre que l'application.
type Contenu = { title?: unknown; body?: unknown; url?: unknown; tag?: unknown };
const texte = (v: unknown) => (typeof v === "string" ? v : "");
const adresseInterne = (v: unknown) =>
  typeof v === "string" && v.startsWith("/") && !v.startsWith("//") ? v : "/notifications";

self.addEventListener("push", (event) => {
  let contenu: Contenu = {};
  try {
    contenu = (event.data?.json() ?? {}) as Contenu;
  } catch {
    contenu = {};
  }
  const titre = texte(contenu.title);
  event.waitUntil(
    self.registration.showNotification(titre, {
      body: texte(contenu.body),
      tag: texte(contenu.tag) || undefined,
      icon: "/icone/192",
      badge: "/icone/96",
      lang: "fr",
      data: { url: adresseInterne(contenu.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = adresseInterne((event.notification.data as { url?: unknown } | null)?.url);
  event.waitUntil(
    (async () => {
      const fenetres = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const ouverte = fenetres.find((f) => new URL(f.url).origin === self.location.origin);
      if (ouverte) {
        await ouverte.focus();
        await ouverte.navigate(url).catch(() => undefined);
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
