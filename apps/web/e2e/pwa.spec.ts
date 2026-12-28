import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// Lot 24 · L'application installable (V06-17), les notifications (V06-18) et le guide d'installation (V06-19).
// Compte fictif à part (seed.sql, lot 24) : notif-fidele@ à Montréal. Le service worker est AUTORISÉ ici seulement.
// Le service de notifications du navigateur (Google) n'est pas joignable depuis le conteneur de test : l'abonnement du
// navigateur (et sa permission) est remplacé par un abonnement fictif (https://push.exemple.test), enregistré pour de vrai par le serveur.
// L'envoi lui-même est vérifié par les tests unitaires (lib/push/file.ts) et la base (push_notifications.test.sql).
const BASE = "http://vdh.localhost:3000";
test.use({ serviceWorkers: "allow" });

test("installable, réglages des notifications, consultation hors ligne, guide d'installation", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil (Chromium)");
  test.slow();
  await page.addInitScript(() => {
    const cle = "abonnement-fictif-e2e";
    const fictif = () => ({
      endpoint: "https://push.exemple.test/e2e/notif-fidele",
      toJSON: () => ({
        endpoint: "https://push.exemple.test/e2e/notif-fidele",
        expirationTime: null,
        keys: { p256dh: `B${"A".repeat(86)}`, auth: "a".repeat(22) },
      }),
      unsubscribe: async () => {
        localStorage.removeItem(cle);
        return true;
      },
    });
    // Chromium sans écran répond « refusé » à toute demande de notification : la permission est simulée aussi
    const permis = "permission-fictive-e2e";
    Object.defineProperty(Notification, "permission", {
      get: () => (localStorage.getItem(permis) ? "granted" : "default"),
    });
    Notification.requestPermission = async () => {
      localStorage.setItem(permis, "1");
      return "granted";
    };
    PushManager.prototype.subscribe = async function () {
      localStorage.setItem(cle, "1");
      return fictif() as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async function () {
      return (localStorage.getItem(cle) ? fictif() : null) as unknown as PushSubscription;
    };
  });
  await connecterFidele(page, "notif-fidele@test.local");

  // V06-17 · Le manifeste aux couleurs de l'église, ses icônes, le service worker
  const manifeste = await page.evaluate(async () => {
    const lien = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const r = await fetch(lien!.href);
    return r.json();
  });
  expect(manifeste).toMatchObject({
    name: "Vases d'honneur",
    display: "standalone",
    start_url: "/",
    // La barre du téléphone : le fond de la page (seed.sql, surface-page), pas le vert de l'église
    theme_color: "#F3F6F5",
    background_color: "#F3F6F5",
  });
  const icone = await page.evaluate(async () => {
    const r = await fetch("/icone/192");
    const image = await createImageBitmap(await r.blob());
    return { type: r.headers.get("content-type"), largeur: image.width, hauteur: image.height };
  });
  expect(icone).toEqual({ type: "image/png", largeur: 192, hauteur: 192 });
  const portee = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(portee).toBe(`${BASE}/`);

  // Les réglages, par l'engrenage de « Moi »
  await page.goto(`${BASE}/moi`);
  await page.getByRole("link", { name: "Réglages" }).click();
  await expect(page).toHaveURL(`${BASE}/moi/reglages`);
  await expect(page.getByRole("heading", { name: "Réglages", level: 1 })).toBeVisible();

  // V06-18 · Cet appareil
  await page.getByRole("button", { name: "Recevoir les notifications ici" }).click();
  await expect(page.getByText("Les notifications arrivent sur ce téléphone.")).toBeVisible();
  await page.screenshot({ path: `tmp/captures/reglages-${info.project.name}.png`, fullPage: true });

  // Les préférences : couper le direct, déplacer les heures calmes
  // (rejouable : le compte garde ses choix d'un passage à l'autre)
  const direct = page.getByRole("switch", { name: /Début du direct/ });
  // Lot C · Plus de bouton « Enregistrer » : chaque changement s'enregistre tout seul
  // Un passage précédent a pu le laisser coupé : on le rallume d'abord, sinon rien ne change et rien ne s'enregistre
  if (!(await direct.isChecked())) {
    await Promise.all([
      page.waitForResponse((reponse) => reponse.request().method() === "POST"),
      direct.check(),
    ]);
    await page.reload();
  }
  await direct.uncheck();
  await expect(page.getByText("Vos choix sont enregistrés.")).toBeVisible();
  await page.getByText("Heures calmes", { exact: true }).click();
  await Promise.all([
    page.waitForResponse((reponse) => reponse.request().method() === "POST"),
    page.getByLabel("De", { exact: true }).fill("21:30"),
  ]);
  await page.reload();
  await expect(page.getByRole("switch", { name: /Début du direct/ })).not.toBeChecked();
  await page.getByText("Heures calmes", { exact: true }).click();
  await expect(page.getByLabel("De", { exact: true })).toHaveValue("21:30");
  await expect(page.getByText("Les notifications arrivent sur ce téléphone.")).toBeVisible();

  // Une plage vide : refusée
  await page.getByLabel("à", { exact: true }).fill("21:30");
  // L'échec est écrit sous le bouton (role="alert") ET dans le bandeau rouge : on lit celui du formulaire
  await expect(
    page.getByRole("alert").filter({
      hasText: "Vérifiez les heures calmes : le début et la fin doivent être différents.",
    }),
  ).toBeVisible();

  // Ne plus recevoir sur cet appareil
  await page.getByRole("button", { name: "Ne plus les recevoir ici" }).click();
  await expect(page.getByRole("button", { name: "Recevoir les notifications ici" })).toBeVisible();

  // V06-19 · Le guide, depuis l'aide
  await page.getByRole("link", { name: /Installer l'application/ }).click();
  await expect(page).toHaveURL(`${BASE}/installer`);
  await expect(page.getByRole("region", { name: "Sur iPhone" })).toContainText(
    "Choisissez « Sur l'écran d'accueil », puis « Ajouter ».",
  );
  await expect(page.getByRole("region", { name: "Sur Android" })).toContainText(
    "Touchez le menu, en haut à droite.",
  );
  await page.screenshot({
    path: `tmp/captures/installer-${info.project.name}.png`,
    fullPage: true,
  });

  // V06-17 · Hors ligne : l'accueil et les messages restent consultables (dernière version gardée)
  await page.goto(`${BASE}/`);
  await page.goto(`${BASE}/messages`);
  await page.goto(`${BASE}/`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Bonjour, Notification" }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Bonjour, Notification" }),
  ).toBeVisible();
  await page.goto(`${BASE}/messages`);
  await expect(page.getByRole("heading", { name: "Messages et annonces" })).toBeVisible();
  await context.setOffline(false);

  // Une page de l'administration n'est jamais gardée
  const gardees = await page.evaluate(async () => {
    const cache = await caches.open("pages-fidele");
    return (await cache.keys()).map((r) => new URL(r.url).pathname).sort();
  });
  expect(gardees).toEqual(["/", "/messages"]);

  // À la déconnexion, tout ce qui était gardé est effacé
  await page.goto(`${BASE}/moi`);
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(`${BASE}/connexion`);
  // La page de connexion réinstalle aussitôt le service worker, qui garde de nouveau les fichiers PUBLICS de
  // l'application (polices, styles). On attend qu'il soit prêt, puis on vérifie que rien d'autre n'est gardé : ni page,
  // ni donnée du fidèle.
  const restes = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const adresses: string[] = [];
    for (const nom of await caches.keys()) {
      const cache = await caches.open(nom);
      adresses.push(...(await cache.keys()).map((r) => new URL(r.url).pathname));
    }
    return { pages: await caches.has("pages-fidele"), adresses };
  });
  expect(restes.pages).toBe(false);
  expect(
    restes.adresses.filter(
      (a) => !a.startsWith("/_next/static/") && !a.includes("/storage/v1/object/public/branding/"),
    ),
  ).toEqual([]);
});
