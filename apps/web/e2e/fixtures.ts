import { cleStockageVisite } from "@kairo/core";
import { test as base, expect } from "@playwright/test";

// Le « test » de tous les tests de parcours : rien ne sort de la machine. Toute requête vers un autre hôte que
// localhost, *.localhost ou 127.0.0.1 est refusée (comme scripts/capture-app.mjs) : un test ne doit jamais
// dépendre d'un service extérieur, ni lui envoyer quoi que ce soit.
function estLocal(adresse: URL): boolean {
  const hote = adresse.hostname;
  return hote === "localhost" || hote === "127.0.0.1" || hote.endsWith(".localhost");
}

// Visite guidée · Déjà vue sur l'appareil de chaque test (sinon sa carte se poserait sur les boutons que les tests
// touchent). La visite elle-même est testée dans e2e/visite.spec.ts, qui l'ouvre par ?visite=1.
const VISITES_VUES = [cleStockageVisite("fidele"), cleStockageVisite("admin")];
function marquerVisitesVues(cles: string[]) {
  try {
    for (const cle of cles) window.localStorage.setItem(cle, "1");
  } catch {
    // Pas de stockage sur cette page (about:blank) : rien à faire
  }
}

export const test = base.extend({
  // Aussi pour les contextes ouverts par browser.newContext() dans un test
  browser: [
    async ({ browser }, utiliser) => {
      const ouvrir = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const contexte = await ouvrir(options);
        await contexte.addInitScript(marquerVisitesVues, VISITES_VUES);
        return contexte;
      };
      await utiliser(browser);
    },
    { scope: "worker" },
  ],
  context: async ({ context }, utiliser) => {
    await context.addInitScript(marquerVisitesVues, VISITES_VUES);
    await utiliser(context);
  },
  page: async ({ page }, utiliser) => {
    await page.route(/^https?:\/\//, (route) =>
      estLocal(new URL(route.request().url())) ? route.continue() : route.abort(),
    );
    await utiliser(page);
  },
});

export { expect };
