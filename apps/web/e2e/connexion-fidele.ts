import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { dernierCourriel } from "./mailpit";

// Connexion d'un fidèle par code reçu par courriel (Mailpit), comme accueil.spec.ts. Un compte par test : un nouveau
// code remplace le précédent, deux tests en parallèle sur un même compte se gêneraient.
export async function connecterFidele(
  page: Page,
  email: string,
  base = "http://vdh.localhost:3000",
) {
  await page.goto(`${base}/connexion`);
  const depuis = Date.now();
  await page.getByLabel("Courriel", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Recevoir mon code", exact: true }).click();
  const courriel = await dernierCourriel(email, depuis);
  expect(courriel).not.toBeNull();
  await page.getByLabel("Code de connexion").fill(courriel!.code);
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(page).toHaveURL(`${base}/`);
}
