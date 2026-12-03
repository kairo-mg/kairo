import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";
import { dernierCourriel } from "./mailpit";

// Lot E4 · Le mot de passe facultatif du fidèle, avec un compte à part (motdepasse-fidele@, Montréal, seed.sql) :
// avant d'en avoir un, la connexion par mot de passe refuse sans rien révéler ; « Moi » › Réglages : un code reçu par
// courriel, puis le mot de passe ; sur un « nouvel appareil » (cookies effacés), la connexion par mot de passe ouvre
// l'accueil. La liste des appareils montre « Cet appareil ».
const BASE = "http://vdh.localhost:3000";
const EMAIL = "motdepasse-fidele@test.local";
const MOT_DE_PASSE = `un cantique au matin ${Date.now()}`;

test("mot de passe facultatif : refusé avant, créé avec un code, puis connexion par mot de passe", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "android", "un compte à part : un seul appareil (téléphone)");
  test.slow();

  // Sans mot de passe : la même réponse qu'un mot de passe faux
  await page.goto(`${BASE}/connexion`);
  await page.getByRole("button", { name: "Me connecter avec mon mot de passe" }).click();
  await page.getByLabel("Courriel", { exact: true }).fill(EMAIL);
  await page.getByLabel("Mot de passe", { exact: true }).fill("pas le bon mot de passe");
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(
    page.getByText(
      "Ce courriel et ce mot de passe ne correspondent pas. Vous pouvez aussi recevoir un code par courriel.",
    ),
  ).toBeVisible();

  // Créer son mot de passe dans « Moi » › Réglages, après un code reçu par courriel
  await connecterFidele(page, EMAIL);
  await page.goto(`${BASE}/moi/reglages`, { waitUntil: "domcontentloaded" });
  const securite = page.getByRole("region", { name: "Compte et sécurité" });
  // Lot V1b · Les lignes de la planche s'ouvrent au toucher : les appareils, puis le mot de passe
  await securite.getByText("Appareils connectés", { exact: true }).click();
  await expect(securite.getByText("Cet appareil")).toBeVisible();
  await securite.getByText("Mot de passe", { exact: true }).click();
  // Le compte vient de recevoir un code de connexion : la limite d'envoi de Supabase (1 s en local) passe d'abord
  await page.waitForTimeout(1_100);
  const depuis = Date.now();
  await securite.getByRole("button", { name: "Recevoir un code" }).click();
  const courriel = await dernierCourriel(EMAIL, depuis);
  expect(courriel).not.toBeNull();
  await securite.getByLabel("Code reçu par courriel").fill(courriel!.code);
  await securite.getByLabel("Mot de passe (12 caractères au moins)").fill(MOT_DE_PASSE);
  await securite.getByLabel("Confirmer le mot de passe").fill(MOT_DE_PASSE);
  await securite.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(securite.getByRole("status")).toContainText("Mot de passe enregistré.");

  // Un « nouvel appareil » : la connexion par mot de passe ouvre l'accueil
  await context.clearCookies();
  await page.goto(`${BASE}/connexion`);
  await page.getByRole("button", { name: "Me connecter avec mon mot de passe" }).click();
  await page.getByLabel("Courriel", { exact: true }).fill(EMAIL);
  await page.getByLabel("Mot de passe", { exact: true }).fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/`);
});
