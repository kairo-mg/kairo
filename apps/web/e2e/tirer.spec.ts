import type { Page } from "@playwright/test";
import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// Lot F2 · « Tirer pour actualiser » dans l'espace fidèle : un vrai geste tactile (Chromium, téléphone Android), en
// haut de l'accueil. Un tirer franc redemande l'écran au serveur (requête RSC de router.refresh), en silence (lot
// V1c : ni roue ni déplacement, le rebond est celui du téléphone) ; un petit geste ne recharge rien. Revenir dans
// l'application après une minute met aussi l'écran à jour. Compte à part (seed.sql, lot F2) : tirer-fidele@ (Montréal).
const BASE = "http://vdh.localhost:3000";

// Un doigt posé en (x, y), descendu de `descente` pixels en plusieurs étapes, puis relevé (protocole du navigateur)
async function tirer(page: Page, x: number, y: number, descente: number) {
  const cdp = await page.context().newCDPSession(page);
  const point = (dy: number) => [{ x, y: y + dy, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0) });
  for (let pas = 1; pas <= 10; pas++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point((descente * pas) / 10),
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("tirer pour actualiser : un tirer franc recharge l'écran, un petit geste non", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "android", "un compte : un seul appareil (Chromium, tactile)");
  await connecterFidele(page, "tirer-fidele@test.local");
  const ecran = page.locator("[data-ecran-fidele]");
  await expect(ecran).toBeVisible();
  expect(await page.locator("[data-defilement]").evaluate((el) => el.scrollTop)).toBe(0);
  // Une requête RSC qui n'est pas un préchargement de lien (les onglets en préchargent) : router.refresh
  const estRechargement = (requete: { headers(): Record<string, string> }) =>
    requete.headers()["rsc"] === "1" && requete.headers()["next-router-prefetch"] === undefined;

  // Un tirer franc : l'écran est redemandé au serveur. Répété tant que React n'a pas branché les écouteurs du geste
  // (juste après l'arrivée sur l'accueil). Aucune roue ni déplacement : rien n'est dessiné par-dessus l'écran.
  await expect(async () => {
    const rechargement = page.waitForRequest(estRechargement, { timeout: 3_000 });
    await tirer(page, 200, 220, 320);
    await rechargement;
  }).toPass({ timeout: 20_000 });
  await expect(ecran.locator(":scope > [aria-busy]")).toHaveCount(0);
  await expect(ecran.locator(":scope > div")).not.toHaveClass(/translate/);

  // Un petit geste (sous le seuil), écouteurs branchés : aucune requête au serveur, la page revient en place
  const requetes: string[] = [];
  page.on("request", (requete) => {
    if (estRechargement(requete)) requetes.push(requete.url());
  });
  await tirer(page, 200, 220, 60);
  await page.waitForTimeout(800);
  expect(requetes).toHaveLength(0);
  // L'écran est toujours là, sans rechargement complet de la page
  await expect(page).toHaveURL(`${BASE}/`);
  await expect(ecran).toBeVisible();

  // Lot V1c · Le retour dans l'application après plus d'une minute : l'écran se met à jour tout seul, sans roue
  const retour = page.waitForRequest(estRechargement, { timeout: 5_000 });
  await page.evaluate(() => {
    const etat = (valeur: DocumentVisibilityState) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => valeur });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    etat("hidden");
    const maintenant = Date.now.bind(Date);
    Date.now = () => maintenant() + 61_000;
    etat("visible");
  });
  await retour;
  await expect(ecran).toBeVisible();
});
