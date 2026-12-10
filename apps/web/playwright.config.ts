import { defineConfig, devices } from "@playwright/test";

// Tests de parcours (V01-17). Ils tournent TOUJOURS dans l'image Docker de Playwright (pnpm test:e2e), pour que
// les captures de référence (toHaveScreenshot) soient les mêmes sur chaque poste et dans la CI.
//
// L'application doit déjà tourner sur la machine (pnpm dev, ou next start comme dans la CI) : ces tests ne la
// lancent pas, car elle tourne hors du conteneur. Le relais (e2e/relais.ts) fait le pont entre les deux.
//
//   pnpm test:e2e                              tous les tests
//   pnpm test:e2e -- --update-snapshots        refaire les captures de référence (après un changement VOULU)
//
// Projets (fiche V01-21) : les tests de parcours tournent sur un vrai moteur de chaque famille. WebKit sous Linux
// n'est PAS Safari : un essai sur un vrai iPhone reste nécessaire (modèle de demande de fusion).
const enCI = Boolean(process.env.CI);

// Les fichiers de admin/ qui ne testent QUE l'administration : elle est faite pour l'ordinateur et la tablette (règle 15),
// ils ne tournent donc pas sur les projets téléphone (24 novembre 2026). C'était l'essentiel du temps des tests et des
// collisions de connexion (les mêmes comptes, sur quatre appareils en parallèle). Les fichiers de admin/ qui testent
// AUSSI une page des fidèles (absences, invitations, adhésions, pointage, scan, cultes, formulaires mobiles) restent sur
// les téléphones. Un nouveau fichier de admin/ qui ne teste que l'administration s'ajoute à cette liste.
const ADMINISTRATION_SEULEMENT =
  /admin\/(activation|appareils|archivage|borne|codes-http|connexion|direct|fideles|fil-ariane|gabarit|invitations|menu-telephone|messages|offline-pointage|parcours|pastoral-notes|pastoral-visits|roles|sensitive-access|structures|suivi|suppression|tablette|welcome)\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  // Dans le conteneur, relaie les ports de l'application et de Supabase vers la machine (voir e2e/relais.ts)
  globalSetup: "./e2e/relais.ts",
  // Les références sont rangées par projet : e2e/__captures__/connexion.spec.ts/iphone/connexion-vdh.png
  snapshotPathTemplate: "{testDir}/__captures__/{testFilePath}/{projectName}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: enCI,
  retries: enCI ? 1 : 0,
  // En local, trois navigateurs en parallèle au plus : au-delà, la machine (8 cœurs, avec l'application et Supabase)
  // sature et des tests dépassent leurs 30 s au hasard (24 novembre 2026). En CI, Playwright choisit (2 cœurs).
  workers: enCI ? undefined : 3,
  // La CI ne crée jamais de référence : une référence absente doit faire échouer le test
  updateSnapshots: enCI ? "none" : "missing",
  reporter: enCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://vdh.localhost:3000",
    locale: "fr-CA",
    timezoneId: "America/Toronto",
    colorScheme: "light",
    trace: "retain-on-failure",
    // V06-17 · Le service worker de l'application est bloqué dans les tests : une page servie par son cache ou une requête
    // qu'il intercepte fausserait les autres parcours. Le test de l'application installable (pwa.spec.ts) l'autorise.
    serviceWorkers: "block",
  },
  expect: {
    // Une capture tolère l'anticrénelage des polices, pas un changement de mise en page
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled", caret: "hide" },
  },
  projects: [
    { name: "iphone", testIgnore: ADMINISTRATION_SEULEMENT, use: { ...devices["iPhone 14"] } },
    { name: "android", testIgnore: ADMINISTRATION_SEULEMENT, use: { ...devices["Pixel 7"] } },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    // L'administration seulement (règle 15 : ordinateur et tablette pour /admin)
    {
      name: "tablette",
      testMatch: /admin\/.*\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 }, hasTouch: true },
    },
  ],
});
