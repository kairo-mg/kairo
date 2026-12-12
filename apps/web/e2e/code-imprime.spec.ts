import type { Browser, Page } from "@playwright/test";
import { qrToken, qrWindow } from "../../../packages/core/src/qr";
import { seConnecterAdmin } from "./admin/aides";
import { bandeau, expect, test } from "./fixtures";
import { dernierCourriel } from "./mailpit";

// Décision 36 · Le QR IMPRIMÉ, de bout en bout : le pasteur crée (ou régénère) le code ; sans session, la page publique
// montre l'église et ses programmes ouverts à toute l'église ; « Je suis nouveau » dépose une DEMANDE (aucune fiche) ;
// l'accueil la valide. Avec un courriel : un courriel part. Sans courriel : au prochain scan du QR TOURNANT, le même
// numéro reprend la fiche validée. Un code régénéré ne mène plus nulle part.
const BASE = "http://vdh.localhost:3000";
const CLE_TEST = "kairo-local-qr-secret-de-test-0123456789";
const VDH = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };

test.skip(({ isMobile }) => isMobile, "un seul navigateur pour un parcours qui écrit");
test.describe.configure({ mode: "serial" });

async function sansDebordement(page: Page) {
  const largeurs = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    ecran: document.documentElement.clientWidth,
  }));
  expect(largeurs.page, "aucun défilement horizontal").toBeLessThanOrEqual(largeurs.ecran);
}

// Le pasteur crée ou régénère le code ; l'adresse imprimée est affichée sous le QR
async function nouveauCode(browser: Browser): Promise<string> {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto(`${BASE}/admin/qr`);
  const section = page.getByRole("region", { name: "Code à imprimer" });
  await expect(section).toBeVisible();
  const existant = section.getByText(/\/q\//);
  const avant = (await existant.count()) > 0 ? await existant.textContent() : null;
  await section.getByRole("button", { name: /Créer le code à imprimer|Régénérer le code/ }).click();
  await expect(bandeau(page).getByText("C'est fait. Le nouveau code est prêt.")).toBeVisible();
  const adresse = section.getByText(/^http:\/\/vdh\.localhost:3000\/q\/[A-Za-z0-9_-]{22}$/);
  await expect(adresse).not.toHaveText(avant ?? "");
  await expect(section.getByRole("img", { name: /Code QR à imprimer/ })).toBeVisible();
  await expect(section.getByRole("link", { name: "Télécharger l'image" })).toHaveAttribute(
    "download",
    "code-qr-eglise.svg",
  );
  const url = (await adresse.textContent())!;
  await contexte.close();
  return url;
}

async function deposerDemande(page: Page, url: string, prenom: string, contact: string) {
  await page.goto(url);
  await page.getByRole("link", { name: "Je suis nouveau : faire une demande" }).click();
  await expect(page).toHaveURL(`${BASE}/inscription`);
  await expect(page.getByRole("heading", { level: 1, name: "Votre fiche" })).toBeFocused();
  await page.getByLabel("Prénom").fill(prenom);
  await page.getByLabel("Nom", { exact: true }).fill("Demande");
  await page.getByRole("button", { name: "Femme" }).click();
  await page.getByLabel("Courriel ou téléphone").fill(contact);
  await page.getByLabel("Comment avez-vous connu l'église ?").selectOption("friend");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Votre foyer" })).toBeFocused();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page
    .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
    .check();
  await page.getByRole("button", { name: "Créer ma fiche" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Merci, ${prenom} !` })).toBeVisible();
  await expect(
    page.getByText("Votre demande est envoyée à l'accueil de Vases d'honneur.", { exact: false }),
  ).toBeVisible();
}

async function validerParLAccueil(browser: Browser, contact: string) {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  await seConnecterAdmin(page, "accueil@test.local");
  await page.goto(`${BASE}/admin/inscriptions`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Demandes d'inscription" }),
  ).toBeVisible();
  const ligne = page.getByRole("listitem").filter({ hasText: contact });
  await expect(ligne).toBeVisible();
  await ligne.getByRole("button", { name: /^Valider la demande de/ }).click();
  // La ligne validée disparaît (la page se rafraîchit, et emporte avec elle le « C'est fait. » de la ligne : on ne
  // l'attend donc pas, il pouvait ne jamais s'afficher) ; puis elle reste absente après rechargement
  await expect(ligne).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: contact })).toHaveCount(0);
  await contexte.close();
}

test("avec un courriel : page publique, demande, validation, courriel ; l'ancien code ne mène plus nulle part", async ({
  page,
  browser,
}) => {
  const ancien = await nouveauCode(browser);
  const url = await nouveauCode(browser);
  expect(url).not.toBe(ancien);

  // L'ancien code : la même page « introuvable » qu'un code inventé
  const reponse = await page.goto(ancien);
  expect(reponse?.status()).toBe(404);

  // La page publique, sans session, jamais indexée, sans débordement sur un petit téléphone
  await page.setViewportSize({ width: 360, height: 740 });
  const publique = await page.goto(url);
  expect(publique?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  await expect(
    page.getByRole("heading", { level: 1, name: "Bienvenue à Vases d'honneur Saint-Hyacinthe" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Cultes et programmes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Me connecter" })).toHaveAttribute(
    "href",
    "/connexion",
  );
  await sansDebordement(page);

  const adresse = `demande-${Date.now()}@test.local`;
  await deposerDemande(page, url, "Imprime", adresse);
  await expect(page.getByText("vous recevez un courriel", { exact: false })).toBeVisible();
  await sansDebordement(page);

  const depuis = Date.now();
  await validerParLAccueil(browser, adresse);
  expect(await dernierCourriel(adresse, depuis), "un courriel part à la validation").not.toBeNull();
});

test("sans courriel : validée, puis reprise au prochain scan du QR tournant avec le même numéro", async ({
  page,
  browser,
}) => {
  const url = await nouveauCode(browser);
  const chiffres = String(Date.now()).slice(-7);
  const numero = `438 ${chiffres.slice(0, 3)}-${chiffres.slice(3)}`;
  await deposerDemande(page, url, "Reprise", numero);
  await expect(page.getByText("scannez le code de l'entrée", { exact: false })).toBeVisible();
  await validerParLAccueil(browser, numero);

  // Sur place : le QR tournant, et le même numéro (autre prénom tapé) : la fiche validée est reprise, pas doublée
  const jeton = await qrToken(CLE_TEST, VDH, qrWindow(Date.now()));
  await page.goto(`${BASE}/c/saint-hyacinthe?t=${jeton}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Votre fiche" })).toBeFocused();
  await page.getByLabel("Prénom").fill("Autre");
  await page.getByLabel("Nom", { exact: true }).fill("Prenom");
  await page.getByRole("button", { name: "Femme" }).click();
  await page.getByLabel("Courriel ou téléphone").fill(`+1 ${numero}`);
  await page.getByLabel("Comment avez-vous connu l'église ?").selectOption("friend");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page
    .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
    .check();
  await page.getByRole("button", { name: "Créer ma fiche" }).click();
  await expect(page).toHaveURL(`${BASE}/`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Reprise");
});

test("un code inventé : introuvable, et aucune demande possible", async ({ page }) => {
  expect((await page.goto(`${BASE}/q/CodeInventeCodeInvente`))?.status()).toBe(404);
  await page.goto(`${BASE}/q/CodeInventeCodeInvente/demande`, { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(`${BASE}/entree?raison=scan`);
});
