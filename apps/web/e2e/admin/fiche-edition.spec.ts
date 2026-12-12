import type { Page } from "@playwright/test";
import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// Lot H1 · Corriger une fiche et gérer un foyer depuis l'administration. À Montréal (comptes fiches-pasteur@ et
// fiches-accueil@, seed.sql) ; les personnes sont créées par le test (noms fictifs et uniques) : aucune fiche partagée
// n'est modifiée, et les écrans de Saint-Hyacinthe que d'autres parcours capturent ne changent pas.
const BASE = "http://vdh.localhost:3000";

// Crée une fiche par le formulaire de l'accueil et renvoie l'adresse de sa fiche
async function creerFiche(page: Page, prenom: string, nom: string) {
  await page.goto(`${BASE}/admin/fideles/ajouter`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Prénom").fill(prenom);
  await page.getByLabel("Nom", { exact: true }).fill(nom);
  await page.getByLabel("La personne a entendu et accepté ce consentement.").check();
  await page.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  const lien = page.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" });
  await expect(lien).toBeVisible();
  return (await lien.getAttribute("href"))!;
}

test("accueil : corrige le nom et les coordonnées, sans le sexe ni la date de naissance", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  const suffixe = `${Date.now()}`;
  await seConnecterAdmin(page, "fiches-accueil@test.local");
  const fiche = await creerFiche(page, "Corrigée", `Fictive ${suffixe}`);
  await page.goto(`${BASE}${fiche}`, { waitUntil: "domcontentloaded" });

  await page.getByText("Modifier la fiche", { exact: true }).click();
  const edition = page.getByRole("region", {
    name: `Modifier la fiche de Corrigée Fictive ${suffixe}`,
  });
  await expect(edition.getByLabel("Date de naissance")).toHaveCount(0);
  await expect(edition.getByLabel("Sexe")).toHaveCount(0);
  await edition.getByLabel("Nom", { exact: true }).fill(`Corrigé ${suffixe}`);
  await edition.getByLabel("Téléphone").fill("450 555-0142");
  await edition.getByLabel("Courriel").fill(`corrigee-${suffixe}@exemple.test`);
  await edition.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(bandeau(page).getByText("Fiche enregistrée.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Corrigée Corrigé ${suffixe}`);
  await expect(page.getByText(`corrigee-${suffixe}@exemple.test`)).toBeVisible();
  await expect(page.getByText("450 555-0142")).toBeVisible();
});

test("pasteur : date de naissance, foyer créé, enfant ajouté puis retiré, foyer dissous", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  test.slow();
  const suffixe = `${Date.now()}`;
  await seConnecterAdmin(page, "fiches-pasteur@test.local");

  // Le courriel d'une personne qui a un compte ne se modifie pas ici (natif-fidele@, Montréal, seulement lue)
  await page.goto(`${BASE}/admin/fideles/ae000017-0000-4000-8000-000000000001`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByText("Modifier la fiche", { exact: true }).click();
  await expect(page.getByLabel("Courriel", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByText("Ce courriel sert à la connexion de la personne")).toBeVisible();

  await creerFiche(page, "Enfant", `Foyer ${suffixe}`);
  const parent = await creerFiche(page, "Parent", `Foyer ${suffixe}`);
  await page.goto(`${BASE}${parent}`, { waitUntil: "domcontentloaded" });

  // Le pasteur corrige aussi la date de naissance
  await page.getByText("Modifier la fiche", { exact: true }).click();
  const edition = page.getByRole("region", {
    name: `Modifier la fiche de Parent Foyer ${suffixe}`,
  });
  await edition.getByLabel("Date de naissance").fill("1980-04-12");
  await edition.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(bandeau(page).getByText("Fiche enregistrée.")).toBeVisible();
  await expect(edition.getByLabel("Date de naissance")).toHaveValue("1980-04-12");

  const foyer = page.getByRole("region", { name: "Foyer", exact: true });
  // Après chaque action, l'écran change (le formulaire laisse place au suivant) : on vérifie le nouvel état
  await foyer.getByRole("button", { name: "Créer son foyer", exact: true }).click();
  // La gestion du foyer est repliée : la carte garde sa hauteur dans la grille de la fiche
  await foyer.locator("summary").filter({ hasText: "Gérer le foyer" }).click();
  await expect(foyer.getByRole("button", { name: "Ajouter au foyer", exact: true })).toBeVisible();

  await page.locator("#foyer-enfant").selectOption({ label: `Foyer ${suffixe} Enfant` });
  await foyer.getByRole("button", { name: "Ajouter au foyer", exact: true }).click();
  // Sans l'accord du parent, le navigateur bloque l'envoi (case requise) ; avec, l'enfant est ajouté
  await expect(bandeau(page).getByText("Enfant ajouté au foyer.")).toHaveCount(0);
  await foyer
    .getByLabel("Le parent a donné son accord pour inscrire cet enfant dans son foyer.")
    .check();
  await foyer.getByRole("button", { name: "Ajouter au foyer", exact: true }).click();
  await expect(bandeau(page).getByText("Enfant ajouté au foyer.")).toBeVisible();
  await expect(foyer.getByRole("link", { name: `Enfant Foyer ${suffixe}` })).toBeVisible();

  await page.locator("#foyer-retrait").selectOption({ label: `Enfant Foyer ${suffixe}` });
  await foyer.getByRole("button", { name: "Retirer", exact: true }).click();
  // Lot U · Retirer demande une confirmation
  await foyer.getByRole("button", { name: "Confirmer le retrait", exact: true }).click();
  await expect(foyer.getByRole("link", { name: `Enfant Foyer ${suffixe}` })).toHaveCount(0);

  await foyer.locator("summary").filter({ hasText: "Dissoudre le foyer" }).click();
  await foyer.getByLabel("Je confirme : dissoudre ce foyer.").check();
  await foyer.getByRole("button", { name: "Dissoudre le foyer", exact: true }).click();
  await expect(foyer.getByRole("button", { name: "Créer son foyer", exact: true })).toBeVisible();
});
