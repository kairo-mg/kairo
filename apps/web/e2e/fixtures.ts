import { test as base, expect } from "@playwright/test";

// Le « test » de tous les tests de parcours : rien ne sort de la machine. Toute requête vers un autre hôte que
// localhost, *.localhost ou 127.0.0.1 est refusée (comme scripts/capture-app.mjs) : un test ne doit jamais
// dépendre d'un service extérieur, ni lui envoyer quoi que ce soit.
function estLocal(adresse: URL): boolean {
  const hote = adresse.hostname;
  return hote === "localhost" || hote === "127.0.0.1" || hote.endsWith(".localhost");
}

export const test = base.extend({
  page: async ({ page }, utiliser) => {
    await page.route(/^https?:\/\//, (route) =>
      estLocal(new URL(route.request().url())) ? route.continue() : route.abort(),
    );
    await utiliser(page);
  },
});

export { expect };
