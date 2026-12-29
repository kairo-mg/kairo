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
    page.getByText("Votre fiche sert à vous accueillir et à vous accompagner", { exact: false }),
  ).toBeVisible();
  // La politique complète s'ouvre dans un nouvel onglet : la saisie n'est pas perdue
  const politique = page.getByRole("link", { name: "Lire la politique de confidentialité" });
  await expect(politique).toHaveAttribute("href", "/confidentialite");
  await expect(politique).toHaveAttribute("target", "_blank");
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

  // Lot E2 · Connexion directe : une adresse NOUVELLE arrive tout de suite dans son espace, puis confirme son adresse
  test("une nouvelle personne : fiche créée, connectée tout de suite, puis adresse confirmée", async ({
    page,
  }) => {
    const adresse = `nouveau-${Date.now()}@test.local`;
    const inscription = Date.now();
    await scanner(page);
    await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await remplirLaFiche(page, adresse);
    await page
      .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
      .check();
    await page.getByRole("button", { name: "Créer ma fiche" }).click();

    // Aucun code à saisir : l'accueil de SON espace
    await expect(page).toHaveURL("http://vdh.localhost:3000/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Test");
    // Un scan, une inscription : le cookie d'entrée n'ouvre plus l'inscription
    expect((await page.context().cookies()).find((c) => c.name === "kairo-entree")?.value).toBe(
      "utilisee",
    );

    // Décision 35 · Comme ailleurs : un code de confirmation part tout seul, à saisir plus tard (facultatif)
    expect(await dernierCourriel(adresse, inscription), "le code part tout seul").not.toBeNull();

    // Lot V1c (décision 34) · Rien d'autre n'est demandé sur l'accueil : plus de bandeau de confirmation
    await expect(
      page.getByRole("region", { name: "Confirmez votre adresse courriel" }),
    ).toHaveCount(0);
    // La confirmation, facultative, est dans Moi > Réglages : un code envoyé à l'adresse du compte
    await page.goto("http://vdh.localhost:3000/moi/reglages");
    await page.getByText("Confirmer mon adresse").click();
    const bandeau = page.getByRole("region", { name: "Confirmez votre adresse courriel" });
    await expect(bandeau).toBeVisible();
    // L'intervalle entre deux envois (config.toml, max_frequency = 1 s) : la connexion directe compte pour un
    await page.waitForTimeout(1_100);
    const depuis = Date.now();
    await bandeau.getByRole("button", { name: "Recevoir un code" }).click();
    await expect(bandeau.getByRole("status")).toContainText("Un code vient de vous être envoyé");
    const courriel = await dernierCourriel(adresse, depuis);
    expect(courriel, "le code de confirmation arrive dans Mailpit").not.toBeNull();
    await bandeau.getByLabel("Code reçu par courriel").fill(courriel!.code);
    await bandeau.getByRole("button", { name: "Confirmer" }).click();
    await expect(page.getByText("Merci, votre adresse est confirmée.")).toBeVisible();
    // Confirmée pour de bon : la ligne ne revient pas
    await page.reload();
    await expect(page.getByRole("heading", { name: "Réglages", level: 1 })).toBeVisible();
    await expect(page.getByText("Confirmer mon adresse")).toHaveCount(0);
  });

  // Décision 35 · Un téléphone seulement : son espace tout de suite ; un mot de passe dans Réglages, puis la connexion
  // avec SON NUMÉRO et ce mot de passe ; le même numéro ne crée pas de deuxième fiche
  test("V03-05 : un parent (téléphone seulement) et son enfant, puis la connexion par son numéro", async ({
    page,
    context,
  }) => {
    const chiffres = String(Date.now()).slice(-7);
    const numero = `438 ${chiffres.slice(0, 3)}-${chiffres.slice(3)}`;
    const motDePasse = `un cantique au matin ${chiffres}`;
    await scanner(page);
    await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await remplirLesChamps(page, numero);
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

    // Son espace, tout de suite, sans courriel
    await expect(page).toHaveURL("http://vdh.localhost:3000/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Test");

    // Réglages : le numéro de connexion, et un premier mot de passe sans code
    await page.goto("http://vdh.localhost:3000/moi/reglages", { waitUntil: "domcontentloaded" });
    const securite = page.getByRole("region", { name: "Compte et sécurité" });
    await expect(securite.getByText("Téléphone de connexion")).toBeVisible();
    await securite.getByText("Mot de passe", { exact: true }).click();
    await securite.getByLabel("Mot de passe (12 caractères au moins)").fill(motDePasse);
    await securite.getByLabel("Confirmer le mot de passe").fill(motDePasse);
    await securite.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
    await expect(securite.getByRole("status")).toContainText("Mot de passe enregistré.");
    // Sans courriel, un mot de passe oublié passe par l'accueil
    await page.reload({ waitUntil: "domcontentloaded" });
    await securite.getByText("Mot de passe", { exact: true }).click();
    await expect(
      securite.getByText("Mot de passe oublié ? L'accueil de l'église vous aidera."),
    ).toBeVisible();

    // Un nouvel appareil : son numéro (écrit autrement) et son mot de passe
    await context.clearCookies();
    await page.goto("http://vdh.localhost:3000/connexion");
    await page.getByRole("button", { name: "Me connecter avec mon mot de passe" }).click();
    await page
      .getByLabel("Courriel ou numéro de téléphone", { exact: true })
      .fill(`+1 (438) ${chiffres}`);
    await page.getByLabel("Mot de passe", { exact: true }).fill(motDePasse);
    await page.getByRole("button", { name: "Me connecter", exact: true }).click();
    await expect(page).toHaveURL("http://vdh.localhost:3000/");

    // Le même numéro, à un nouveau scan : pas de deuxième fiche, la connexion est proposée
    await context.clearCookies();
    await scanner(page);
    await page.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Votre fiche" })).toBeFocused();
    await remplirLaFiche(page, numero);
    await page
      .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
      .check();
    await page.getByRole("button", { name: "Créer ma fiche" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Ce numéro a déjà une fiche" }),
    ).toBeVisible();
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
    // Le navigateur reste maître de l'installation : l'événement propose le bouton natif (déplacé ici depuis le
    // parcours d'une adresse nouvelle, qui arrive maintenant directement dans son espace, lot E2)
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
  });
});
