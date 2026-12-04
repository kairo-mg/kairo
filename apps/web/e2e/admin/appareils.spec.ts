import { expect, test } from "../fixtures";
import { CLE_TOTP_TEST, seConnecterAdmin } from "./aides";
import { codeTotp } from "../totp";

// V02-16 · Mes appareils (déconnexion à distance) et, après inactivité, le verrou de l'administration (lot E3).

test("mes appareils : un second appareil apparaît, je le déconnecte, il est renvoyé à la connexion", async ({
  page,
  browser,
}, info) => {
  // Un compte dédié (seed.sql), sur un seul appareil de test : déconnecter « les autres » ne doit rien couper ailleurs
  test.skip(info.project.name !== "desktop", "compte dédié, un seul appareil de test");
  await seConnecterAdmin(page, "appareils@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Mes appareils" })
    .click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/appareils");
  const liste = page.getByRole("region", { name: "Appareils connectés" });
  // Un passage précédent a pu laisser des sessions : on repart de cet appareil seul
  const autres = liste.getByRole("button", { name: "Déconnecter tous les autres appareils" });
  if (await autres.isVisible()) {
    await autres.click();
    await expect(autres).toHaveCount(0);
  }
  await expect(liste.getByRole("listitem")).toHaveCount(1);
  await expect(liste.getByText("Cet appareil")).toBeVisible();

  // Un second appareil se connecte au même compte
  const second = await (await browser.newContext()).newPage();
  await seConnecterAdmin(second, "appareils@test.local");
  await page.reload();
  await expect(liste.getByRole("listitem")).toHaveCount(2);
  await expect(liste.getByText(/^Dernière activité : /)).toHaveCount(2);

  // L'appareil est reconnu par la signature de SON navigateur (le projet « desktop » simule Chrome sous Windows), et
  // non par celle du serveur qui appelle Supabase Auth
  await expect(liste.getByText("Chrome sur Windows", { exact: true })).toHaveCount(1);
  // Je le déconnecte d'ici : il disparaît de la liste…
  await liste.getByRole("button", { name: "Déconnecter Chrome sur Windows" }).click();
  await expect(liste.getByRole("listitem")).toHaveCount(1);
  // … et, sur lui, l'administration renvoie à la connexion dès la page suivante
  await second.goto("http://vdh.localhost:3000/admin");
  await expect(second).toHaveURL("http://vdh.localhost:3000/admin/connexion");
  // Cet appareil-ci reste connecté
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
});

// Lot E3 (décision 30) · 30 minutes sans activité VERROUILLENT l'administration : la session reste (l'espace fidèle
// aussi), et le code de l'application d'authentification seul la rouvre, sans mot de passe
test("inactivité : avertissement à 25 minutes, « Rester connecté », puis verrou à 30 minutes et le code seul le lève", async ({
  page,
}) => {
  test.slow();
  await page.clock.install();
  await seConnecterAdmin(page, "tresorier@test.local");
  const codeDeConnexion = codeTotp(CLE_TOTP_TEST);
  // La surveillance démarre avec React : elle note alors une première activité. Avancer l'horloge avant ne prouverait rien.
  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem("kairo-admin-activite")))
    .not.toBeNull();

  await page.clock.fastForward("26:00");
  const avertissement = page.getByRole("alertdialog", { name: "Toujours là ?" });
  await expect(avertissement).toBeVisible();
  await expect(avertissement.getByRole("button", { name: "Rester connecté" })).toBeFocused();
  await avertissement.getByRole("button", { name: "Rester connecté" }).click();
  await expect(avertissement).toHaveCount(0);

  // 30 minutes sans rien faire : verrouillé, avec un message clair, et le CODE seulement (pas de mot de passe)
  await page.clock.fastForward("31:00");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion?raison=verrou");
  await expect(page.getByRole("status")).toHaveText(
    "L'administration s'est verrouillée après 30 minutes sans activité. Entrez le code de votre application d'authentification pour continuer.",
  );
  await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible();
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveCount(0);
  // Le verrou tient : /admin renvoie à la connexion
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
  await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible();
  // L'espace fidèle, lui, reste ouvert
  await page.goto("http://vdh.localhost:3000/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bonjour");

  // Le code (un nouveau : celui de la connexion ne sert qu'une fois) rouvre l'administration
  await expect.poll(() => codeTotp(CLE_TOTP_TEST), { timeout: 35_000 }).not.toBe(codeDeConnexion);
  await page.goto("http://vdh.localhost:3000/admin/connexion");
  await page.getByLabel("Code", { exact: true }).fill(codeTotp(CLE_TOTP_TEST));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
});
