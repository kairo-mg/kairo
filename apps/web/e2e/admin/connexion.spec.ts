import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";

// V02-08 · Connexion de l'administration (/admin/connexion), distincte de celle des fidèles.
// Comptes de test (seed.sql), mot de passe de test local. Ce fichier est dans e2e/admin/ : il tourne aussi sur la
// tablette (règle 15 : ordinateur et tablette pour l'administration).
const MOT_DE_PASSE = "mot-de-passe-de-test-local";

async function seConnecter(page: Page, email: string, motDePasse = MOT_DE_PASSE) {
  await page.goto("http://vdh.localhost:3000/admin/connexion");
  await page.getByLabel("Courriel").fill(email);
  await page.getByLabel("Mot de passe").fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

test("la page : son nom, son logo, « Administration », sans indexation", async ({ page }, info) => {
  const reponse = await page.goto("http://vdh.localhost:3000/admin/connexion");
  expect(reponse?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  await expect(page).toHaveTitle("Connexion de l'administration · Vases d'honneur");
  await expect(page.getByRole("heading", { level: 1, name: "Connexion" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Logo de Vases d'honneur" })).toBeVisible();
  // Décision 19 : rien de l'église au-delà de son nom et de son logo
  const html = (await reponse?.text()) ?? "";
  for (const interdit of ["Saint-Hyacinthe", "0c000000-0000-4000-8000-000000000001", "Québec"]) {
    expect(html, interdit).not.toContain(interdit);
  }
  if (info.project.name === "desktop" || info.project.name === "tablette") {
    await expect(page).toHaveScreenshot("admin-connexion-vdh.png");
  }
});

test("pasteur : connexion, administration, déconnexion", async ({ page, context }) => {
  await seConnecter(page, "pasteur@test.local");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Administration" })).toBeVisible();
  await expect(page.getByText("Bonjour, Pasteur.")).toBeVisible();
  for (const cookie of (await context.cookies()).filter((c) => c.name.startsWith("sb-"))) {
    expect(cookie.httpOnly, cookie.name).toBe(true);
  }

  // Déjà connecté : la page de connexion renvoie à l'administration
  await page.goto("http://vdh.localhost:3000/admin/connexion");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});

test("mauvais mot de passe et compte inconnu : le MÊME message", async ({ page }) => {
  await seConnecter(page, "adjoint@test.local", "pas-le-bon-mot-de-passe");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Courriel ou mot de passe incorrect.",
  );
  await seConnecter(page, `personne-${Date.now()}@test.local`);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Courriel ou mot de passe incorrect.",
  );
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
  // Puis le bon mot de passe : la connexion réussie remet le compteur d'essais à zéro (V02-17). Sans cela, relancer
  // les tests (quatre appareils, plusieurs passages) finirait par bloquer ce compte de test.
  await seConnecter(page, "adjoint@test.local");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
});

test("5 essais manqués : le compte est bloqué 15 minutes, même avec le bon mot de passe (V02-17)", async ({
  page,
}, info) => {
  // Un courriel propre à ce passage et à cet appareil : un compte inconnu se bloque comme un vrai (rien n'est révélé)
  const adresse = `essais-${info.project.name}-${Date.now()}@test.local`;
  for (let essai = 1; essai <= 4; essai++) {
    await seConnecter(page, adresse, `faux-${essai}`);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "Courriel ou mot de passe incorrect.",
    );
  }
  await seConnecter(page, adresse, "faux-5");
  const bloque =
    "Trop d'essais. La connexion de ce compte est bloquée pendant 15 minutes ; le super admin de l'église est prévenu.";
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(bloque);
  await seConnecter(page, adresse, MOT_DE_PASSE);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(bloque);
});

test("fidèle sans rôle : pas d'accès, pas de session", async ({ page }) => {
  await seConnecter(page, "fidele@test.local");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce compte n'a pas accès à l'administration de Vases d'honneur.",
  );
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});

test("super admin d'une AUTRE communauté : pas d'accès ici", async ({ page }) => {
  await seConnecter(page, "superadmin-test@test.local");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce compte n'a pas accès à l'administration de Vases d'honneur.",
  );
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});

test("sans session, /admin mène à la connexion de l'administration", async ({ page }) => {
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});
