import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Pages de connexion (fidèle et administration) : le texte suit le mode choisi, « Mot de passe oublié ? », « Pas encore
// inscrit ? », le bouton « Afficher le mot de passe », le pied de page légal (Confidentialité, Conditions, Kaïro) et
// les pages légales provisoires, publiques. Aucun débordement horizontal, sur chaque appareil.
const BASE = "http://vdh.localhost:3000";

async function sansDebordement(page: Page) {
  const largeurs = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    ecran: document.documentElement.clientWidth,
  }));
  expect(largeurs.page, "aucun défilement horizontal").toBeLessThanOrEqual(largeurs.ecran);
}

test("connexion des fidèles : aide selon le mode, mot de passe affiché à la demande, pied de page légal", async ({
  page,
}) => {
  await page.goto(`${BASE}/connexion`);
  await expect(
    page.getByText("Nous vous envoyons un code de connexion par courriel."),
  ).toBeVisible();
  await expect(page.getByText("Pas encore inscrit ?", { exact: false })).toBeVisible();
  await sansDebordement(page);

  await page.getByRole("button", { name: "Me connecter avec mon mot de passe" }).click();
  await expect(
    page.getByText("Avec votre courriel ou votre numéro de téléphone", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Nous vous envoyons un code de connexion par courriel.")).toHaveCount(
    0,
  );
  const motDePasse = page.getByLabel("Mot de passe", { exact: true });
  await motDePasse.fill("un cantique au matin");
  await expect(motDePasse).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  await expect(motDePasse).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
  await expect(motDePasse).toHaveAttribute("type", "password");
  await page.getByText("Mot de passe oublié ?").click();
  await expect(
    page.getByText("Sans courriel : l'accueil de l'église vous aidera.", { exact: false }),
  ).toBeVisible();
  await sansDebordement(page);

  const pied = page.getByRole("navigation", { name: "Informations légales" });
  await expect(page.getByText("Propulsé par Kaïro")).toBeVisible();
  await pied.getByRole("link", { name: "Confidentialité" }).click();
  await expect(page).toHaveURL(`${BASE}/confidentialite`);
  await expect(page.getByRole("heading", { level: 1, name: "Confidentialité" })).toBeVisible();
  await expect(page.getByText("Texte provisoire", { exact: false })).toBeVisible();
  await sansDebordement(page);
  await page
    .getByRole("navigation", { name: "Informations légales" })
    .getByRole("link", { name: "Conditions d'utilisation" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Conditions d'utilisation" }),
  ).toBeVisible();
  await sansDebordement(page);
});

test("connexion de l'administration : mot de passe oublié, afficher, pied de page légal", async ({
  page,
}) => {
  await page.goto(`${BASE}/admin/connexion`);
  await page.getByText("Mot de passe oublié ?").click();
  await expect(page.getByRole("link", { name: "Recevoir un code par courriel" })).toHaveAttribute(
    "href",
    "/connexion",
  );
  const motDePasse = page.getByLabel("Mot de passe", { exact: true });
  await motDePasse.fill("x");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  await expect(motDePasse).toHaveAttribute("type", "text");
  await expect(
    page
      .getByRole("navigation", { name: "Informations légales" })
      .getByRole("link", { name: "Confidentialité" }),
  ).toBeVisible();
  await sansDebordement(page);
});

// Aide à la connexion : publique, liée depuis le pied de page, au nom de l'église, sans débordement ; le sommaire mène
// aux sections, les problèmes fréquents s'ouvrent au toucher, chaque lien mène à la bonne page.
test("aide à la connexion : publique, liée depuis le pied de page, sommaire et problèmes fréquents", async ({
  page,
}) => {
  await page.goto(`${BASE}/connexion`);
  await page
    .getByRole("navigation", { name: "Informations légales" })
    .getByRole("link", { name: "Aide", exact: true })
    .click();
  await expect(page).toHaveURL(`${BASE}/aide`);
  await expect(page.getByRole("heading", { level: 1, name: "Aide à la connexion" })).toBeVisible();
  await expect(page.getByText("l'application de Vases d'honneur", { exact: false })).toBeVisible();
  await sansDebordement(page);

  await page.getByRole("link", { name: "Vous avez déjà un compte" }).click();
  await expect(page).toHaveURL(`${BASE}/aide#deja-un-compte`);
  await expect(page.getByRole("link", { name: "Aller à la page de connexion" })).toHaveAttribute(
    "href",
    "/connexion",
  );
  await expect(page.getByRole("link", { name: "Voir le guide en images" })).toHaveAttribute(
    "href",
    "/installer",
  );
  await expect(page.getByRole("link", { name: "Ouvrir l'administration" })).toHaveAttribute(
    "href",
    "/admin/connexion",
  );

  const reponse = page.getByText("regardez dans vos courriels indésirables", { exact: false });
  await expect(reponse).toBeHidden();
  await page.getByText("Je ne reçois pas le code").click();
  await expect(reponse).toBeVisible();
  await sansDebordement(page);
});
