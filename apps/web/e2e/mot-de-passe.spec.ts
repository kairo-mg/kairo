import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// Lot E4, revu par la décision 35 · Le mot de passe facultatif du fidèle, avec un compte à part (motdepasse-fidele@,
// Montréal, seed.sql, sans mot de passe) : avant d'en avoir un, la connexion par mot de passe refuse sans rien révéler ;
// « Moi » › Réglages : le premier se crée directement (la session suffit) ; le changer ensuite demande l'ancien ; sur un
// « nouvel appareil » (cookies effacés), la connexion par mot de passe ouvre l'accueil. La liste des appareils montre
// « Cet appareil ». La base est recréée avant chaque passage de la CI (le compte repart sans mot de passe).
const BASE = "http://vdh.localhost:3000";
const EMAIL = "motdepasse-fidele@test.local";
const PREMIER = `un cantique au matin ${Date.now()}`;
const MOT_DE_PASSE = `un psaume le soir ${Date.now()}`;

test("mot de passe facultatif : refusé avant, créé sans code, changé avec l'ancien, puis connexion", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "android", "un compte à part : un seul appareil (téléphone)");
  test.slow();

  // Sans mot de passe : la même réponse qu'un mot de passe faux
  await page.goto(`${BASE}/connexion`);
  await page.getByRole("button", { name: "Me connecter avec mon mot de passe" }).click();
  await page.getByLabel("Courriel ou numéro de téléphone", { exact: true }).fill(EMAIL);
  await page.getByLabel("Mot de passe", { exact: true }).fill("pas le bon mot de passe");
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(
    page.getByText("Cet identifiant et ce mot de passe ne correspondent pas.", { exact: false }),
  ).toBeVisible();

  // Créer son mot de passe dans « Moi » › Réglages : directement, sans code
  await connecterFidele(page, EMAIL);
  await page.goto(`${BASE}/moi/reglages`, { waitUntil: "domcontentloaded" });
  const securite = page.getByRole("region", { name: "Compte et sécurité" });
  // Lot V1b · Les lignes de la planche s'ouvrent au toucher : les appareils, puis le mot de passe
  await securite.getByText("Appareils connectés", { exact: true }).click();
  await expect(securite.getByText("Cet appareil")).toBeVisible();
  await securite.getByText("Mot de passe", { exact: true }).click();
  await expect(securite.getByLabel("Mot de passe actuel")).toHaveCount(0);
  await securite.getByLabel("Mot de passe (12 caractères au moins)").fill(PREMIER);
  await securite.getByLabel("Confirmer le mot de passe").fill(PREMIER);
  await securite.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(securite.getByRole("status")).toContainText("Mot de passe enregistré.");

  // Le changer : l'ancien est demandé ; un faux est refusé
  await page.reload({ waitUntil: "domcontentloaded" });
  await securite.getByText("Mot de passe", { exact: true }).click();
  await securite.getByLabel("Mot de passe actuel").fill("pas le bon mot de passe");
  await securite.getByLabel("Mot de passe (12 caractères au moins)").fill(MOT_DE_PASSE);
  await securite.getByLabel("Confirmer le mot de passe").fill(MOT_DE_PASSE);
  await securite.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(securite.getByRole("alert")).toContainText(
    "Ce n'est pas votre mot de passe actuel.",
  );
  await securite.getByLabel("Mot de passe actuel").fill(PREMIER);
  await securite.getByLabel("Mot de passe (12 caractères au moins)").fill(MOT_DE_PASSE);
  await securite.getByLabel("Confirmer le mot de passe").fill(MOT_DE_PASSE);
  await securite.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(securite.getByRole("status")).toContainText("Mot de passe enregistré.");

  // Un « nouvel appareil » : la connexion par mot de passe ouvre l'accueil
  await context.clearCookies();
  await page.goto(`${BASE}/connexion`);
  await page.getByRole("button", { name: "Me connecter avec mon mot de passe" }).click();
  await page.getByLabel("Courriel ou numéro de téléphone", { exact: true }).fill(EMAIL);
  await page.getByLabel("Mot de passe", { exact: true }).fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/`);
});
