import type { Page } from "@playwright/test";
import { qrToken, qrWindow } from "../../../packages/core/src/qr";
import { expect, test } from "./fixtures";
import { dernierCourriel } from "./mailpit";

// V03-02, V03-03, V03-04 · L'inscription après le scan du QR de l'entrée : les étapes, le bouton retour, le
// consentement, puis le vrai parcours jusqu'à la connexion (code lu dans Mailpit). Un courriel déjà connu reçoit le
// MÊME écran. Le jeton du QR est calculé avec la clé de TEST locale (scripts/with-supabase-env.mjs).
const CLE_TEST = "kairo-local-qr-secret-de-test-0123456789";
const VDH = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };

async function scanner(page: Page) {
  const jeton = await qrToken(CLE_TEST, VDH, qrWindow(Date.now()));
  await page.goto(`http://vdh.localhost:3000/c/saint-hyacinthe?t=${jeton}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page).toHaveURL("http://vdh.localhost:3000/entree");
}

async function remplirLesChamps(page: Page, contact: string) {
  await page.getByLabel("Prénom").fill("Test");
  await page.getByLabel("Nom", { exact: true }).fill("Inscription");
  await page.getByRole("button", { name: "Femme" }).click();
  await page.getByLabel("Courriel ou téléphone").fill(contact);
  await page.getByLabel("Comment avez-vous connu l'église ?").selectOption("friend");
}

async function remplirLaFiche(page: Page, contact: string) {
  await remplirLesChamps(page, contact);
  await page.getByRole("button", { name: "Continuer" }).click();
  // V03-05 : « Votre foyer », sans enfant
  await expect(page.getByRole("heading", { level: 1, name: "Votre foyer" })).toBeFocused();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vos données" })).toBeFocused();
}

test("les étapes : erreurs reliées aux champs, retour, consentement exigé", async ({ page }) => {
  await scanner(page);
  await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Votre fiche" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Étape 2 sur 4" })).toBeVisible();
  await expect(page).toHaveScreenshot("inscription-fiche.png");

  // Rien de rempli : chaque erreur est annoncée et reliée à son champ
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByLabel("Courriel ou téléphone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Indiquez votre prénom et votre nom.")).toBeVisible();

  // Moins de 14 ans : un parent inscrit l'enfant
  await page.getByLabel("Date de naissance (facultatif)").fill("2020-01-01");
  await remplirLesChamps(page, "ok@test.local");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(
    page.getByText("Avant 14 ans, c'est un parent ou un tuteur qui vous inscrit.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.getByLabel("Date de naissance (facultatif)").fill("");

  // « Membre d'une autre église » : de passage ou faire de cette église la sienne
  await page
    .getByLabel("Êtes-vous membre d'une autre église Vases d'honneur ?")
    .selectOption("oui");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(
    page.getByText("Dites-nous si vous êtes de passage", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("De passage : mon église reste la mienne").check();
  await page.getByRole("button", { name: "Continuer" }).click();

  // V03-05 · Votre foyer : un enfant, ses erreurs, le consentement du parent exigé
  await expect(page.getByRole("heading", { level: 1, name: "Votre foyer" })).toBeFocused();
  await expect(page.getByRole("img", { name: "Étape 3 sur 4" })).toBeVisible();
  await page.getByRole("switch", { name: "Inscrire aussi mes enfants" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByText("Indiquez son prénom.")).toBeVisible();
  await expect(
    page.getByText("Cochez la case pour inscrire vos enfants.", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Prénom").fill("Noah");
  await page.getByLabel("Date de naissance").fill("2000-01-01");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(
    page.getByText("À partir de 14 ans, le jeune crée sa propre fiche", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ajouter un enfant" }).click();
  await page.getByRole("button", { name: "Retirer l'enfant 1" }).click();
  await expect(page.getByLabel("Prénom")).toHaveValue("");
  await page.getByRole("switch", { name: "Inscrire aussi mes enfants" }).click();
  await expect(page.getByRole("switch", { name: "Inscrire aussi mes enfants" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("button", { name: "Continuer" }).click();

  // Vos données : le texte du consentement, la case à cocher obligatoire
  await expect(page.getByRole("heading", { level: 1, name: "Vos données" })).toBeFocused();
  await expect(
    page.getByText("Votre fiche sert à vous accompagner", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Créer ma fiche" }).click();
  await expect(
    page.getByText("Sans votre accord, rien n'est enregistré.", { exact: false }),
  ).toBeVisible();

  // Retour : les réponses sont gardées ; retour encore : la bienvenue
  await page.getByRole("button", { name: "Retour à l'étape précédente" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Votre foyer" })).toBeVisible();
  await page.getByRole("button", { name: "Retour à l'étape précédente" }).click();
  await expect(page.getByLabel("Prénom")).toHaveValue("Test");
  await page.getByRole("link", { name: "Retour à l'étape précédente" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/entree");
});

test("sans scan, pas d'inscription", async ({ page }) => {
  await page.goto("http://vdh.localhost:3000/inscription", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL("http://vdh.localhost:3000/entree");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Scannez le code affiché à l'entrée",
  );
});

test.describe("jusqu'à la connexion", () => {
  // Seulement sur l'ordinateur : ces parcours créent des comptes et lisent la boîte de courriels
  test.skip(({ isMobile }) => isMobile, "un seul navigateur pour un parcours qui écrit");
  test.describe.configure({ mode: "serial" });

  test("une nouvelle personne : fiche créée, code reçu, connectée", async ({ page }) => {
    const adresse = `nouveau-${Date.now()}@test.local`;
    await scanner(page);
    await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await remplirLaFiche(page, adresse);
    const depuis = Date.now();
    await page
      .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
      .check();
    await page.getByRole("button", { name: "Créer ma fiche" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Vérifiez vos courriels" }),
    ).toBeVisible();
    // Le navigateur reste maître de l'installation : l'événement propose le bouton natif.
    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt");
      Object.assign(event, {
        prompt: async () => {
          document.documentElement.dataset.installPrompt = "called";
        },
        userChoice: Promise.resolve({ outcome: "dismissed" }),
      });
      window.dispatchEvent(event);
    });
    await page.getByRole("button", { name: "Ajouter à l’écran d’accueil", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-install-prompt", "called");
    await page.getByRole("button", { name: "Comment ajouter cette page ?" }).click();
    await expect(page.getByText("Sur iPhone :", { exact: false })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Retrouver votre église facilement" }),
    ).toHaveScreenshot("install-prompt.png");
    await page.getByRole("button", { name: "Plus tard" }).click();
    const courriel = await dernierCourriel(adresse, depuis);
    expect(courriel, "le code de connexion arrive dans Mailpit").not.toBeNull();
    await page.getByLabel("Code de connexion").fill(courriel!.code);
    await page.getByRole("button", { name: "Me connecter" }).click();
    await expect(page).toHaveURL("http://vdh.localhost:3000/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Test");

    // Un scan, une inscription : le cookie d'entrée n'ouvre plus l'inscription
    expect((await page.context().cookies()).find((c) => c.name === "kairo-entree")?.value).toBe(
      "utilisee",
    );
  });

  test("V03-05 : un parent (téléphone seulement) et son enfant", async ({ page }) => {
    await scanner(page);
    await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await remplirLesChamps(page, "450 555-0199");
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.getByRole("switch", { name: "Inscrire aussi mes enfants" }).click();
    await page.getByLabel("Prénom").fill("Petit");
    const naissance = new Date(Date.now() - 5 * 365.25 * 86400e3).toISOString().slice(0, 10);
    await page.getByLabel("Date de naissance").fill(naissance);
    await page.getByLabel("Je suis le parent ou le tuteur légal", { exact: false }).check();
    await page.getByRole("button", { name: "Continuer" }).click();
    await page
      .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
      .check();
    await page.getByRole("button", { name: "Créer ma fiche" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Bienvenue, Test !" })).toBeVisible();
  });

  test("un courriel déjà connu : le MÊME écran, et un code de connexion", async ({ page }) => {
    await scanner(page);
    await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await remplirLaFiche(page, "fidele@test.local");
    const depuis = Date.now();
    await page
      .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
      .check();
    await page.getByRole("button", { name: "Créer ma fiche" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Vérifiez vos courriels" }),
    ).toBeVisible();
    expect(await dernierCourriel("fidele@test.local", depuis)).not.toBeNull();
  });
});
