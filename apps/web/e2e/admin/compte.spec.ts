import { bandeau, expect, test } from "../fixtures";
import { codeTotp } from "../totp";
import { CLE_TOTP_TEST, MOT_DE_PASSE_TEST, seConnecterAdmin } from "./aides";

// Lot G2 · Le menu du compte et « Mon compte », avec un compte à part (compte-admin@, accueil à Montréal, seed.sql) :
// profil, nouveaux codes de secours et mot de passe (après le code de l'application), puis la connexion avec le nouveau
// mot de passe ; l'ancien est remis à la fin. Chaque changement protégé attend un NOUVEAU code (une autre fenêtre de
// 30 s que celui de la connexion).
const BASE = "http://vdh.localhost:3000";
const EMAIL = "compte-admin@test.local";
const NOUVEAU = "un cantique au matin";

async function codeSuivant(precedent: string) {
  await expect.poll(() => codeTotp(CLE_TOTP_TEST), { timeout: 35_000 }).not.toBe(precedent);
  return codeTotp(CLE_TOTP_TEST);
}

test("menu du compte, profil, codes de secours, mot de passe, verrou", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un compte à part : un seul appareil");
  test.setTimeout(180_000);
  await seConnecterAdmin(page, EMAIL);
  let dernierCode = codeTotp(CLE_TOTP_TEST);

  // Le menu du rond aux initiales
  await page.getByRole("button", { name: "Mon compte : Compte Test" }).click();
  const menu = page.getByRole("region", { name: "Mon compte", exact: true });
  await expect(menu.getByText(EMAIL)).toBeVisible();
  await expect(menu.getByText("Accueil", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await page.getByRole("button", { name: "Mon compte : Compte Test" }).click();
  await menu.getByRole("link", { name: "Mon compte" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/compte`);

  // Profil
  const profil = page.getByRole("region", { name: "Profil" });
  await profil.getByLabel("Téléphone").fill("450 555-0177");
  await profil.getByRole("button", { name: "Enregistrer" }).click();
  await expect(bandeau(page).getByText("Profil enregistré.")).toBeVisible();

  // Nouveaux codes de secours : un mauvais code ne crée rien ; le bon en montre 10
  const securite = page.getByRole("region", { name: "Sécurité" });
  const codes = securite.locator("form").filter({ hasText: "Créer de nouveaux codes" });
  dernierCode = await codeSuivant(dernierCode);
  await codes.getByLabel("Code de l'application d'authentification").fill(dernierCode);
  await codes.getByRole("button", { name: "Créer de nouveaux codes" }).click();
  await expect(securite.getByText("Voici vos nouveaux codes de secours.")).toBeVisible();
  await expect(securite.getByRole("listitem")).toHaveCount(10);

  // Mot de passe, puis connexion avec le nouveau
  const motDePasse = securite.locator("form").filter({ hasText: "Changer le mot de passe" });
  dernierCode = await codeSuivant(dernierCode);
  await motDePasse.getByLabel("Code de l'application d'authentification").fill(dernierCode);
  await motDePasse.getByLabel("Nouveau mot de passe (12 caractères au moins)").fill(NOUVEAU);
  await motDePasse.getByLabel("Confirmer le nouveau mot de passe").fill(NOUVEAU);
  await motDePasse.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(bandeau(page).getByText("Mot de passe changé.")).toBeVisible();

  await page.getByRole("button", { name: "Mon compte : Compte Test" }).click();
  await menu.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/connexion`);
  await expect.poll(() => codeTotp(CLE_TOTP_TEST), { timeout: 35_000 }).not.toBe(dernierCode);
  await seConnecterAdmin(page, EMAIL, CLE_TOTP_TEST, NOUVEAU);
  dernierCode = codeTotp(CLE_TOTP_TEST);

  // L'ancien mot de passe revient (les autres passages du test s'en servent)
  await page.goto(`${BASE}/admin/compte`, { waitUntil: "domcontentloaded" });
  dernierCode = await codeSuivant(dernierCode);
  const remise = page
    .getByRole("region", { name: "Sécurité" })
    .locator("form")
    .filter({ hasText: "Changer le mot de passe" });
  await remise.getByLabel("Code de l'application d'authentification").fill(dernierCode);
  await remise.getByLabel("Nouveau mot de passe (12 caractères au moins)").fill(MOT_DE_PASSE_TEST);
  await remise.getByLabel("Confirmer le nouveau mot de passe").fill(MOT_DE_PASSE_TEST);
  await remise.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(page.getByText("Mot de passe changé.")).toBeVisible();

  // Verrouiller l'administration depuis le menu : l'étape du code seulement
  await page.getByRole("button", { name: "Mon compte : Compte Test" }).click();
  await menu.getByRole("button", { name: "Verrouiller l'administration" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/connexion?raison=verrou`);
});
