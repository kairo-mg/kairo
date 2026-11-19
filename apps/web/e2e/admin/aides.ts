import type { Page } from "@playwright/test";
import { expect } from "../fixtures";
import { codeTotp } from "../totp";

// Aides des parcours de l'administration (V02-11 : toute l'administration exige la double authentification).
// Comptes de test (seed.sql) : le mot de passe de test, et la clé TOTP fictive des comptes de l'administration.
export const MOT_DE_PASSE_TEST = "mot-de-passe-de-test-local";
export const CLE_TOTP_TEST = "KAIROTESTLOCALKAIROTESTLOCALKAIR";

export async function etapeMotDePasse(page: Page, email: string, motDePasse = MOT_DE_PASSE_TEST) {
  // « domcontentloaded » : l'attente qui compte est celle du formulaire prêt, juste en dessous. Attendre « load » (logo,
  // police) a parfois dépassé 30 s sous WebKit, la machine chargée
  await page.goto("http://vdh.localhost:3000/admin/connexion", { waitUntil: "domcontentloaded" });
  // Le formulaire met le curseur dans « Courriel » une fois React chargé : sans cette attente, un clic trop tôt (machine
  // chargée, quatre appareils en parallèle) envoie le formulaire avant que l'action soit branchée
  // 15 s : le chargement de React peut dépasser les 5 s par défaut quand quatre navigateurs tournent ensemble
  await expect(page.getByLabel("Courriel")).toBeFocused({ timeout: 15_000 });
  await page.getByLabel("Courriel").fill(email);
  await page.getByLabel("Mot de passe").fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

// Connexion complète : mot de passe, puis code de l'application d'authentification
export async function seConnecterAdmin(
  page: Page,
  email: string,
  cle = CLE_TOTP_TEST,
  motDePasse = MOT_DE_PASSE_TEST,
) {
  await etapeMotDePasse(page, email, motDePasse);
  await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill(codeTotp(cle));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
}
