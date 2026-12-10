import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { etapeMotDePasse, seConnecterAdmin } from "./aides";

// Lot P6 · P6-05 · Les squelettes de l'administration (<Suspense>) ne doivent pas mentir sur les codes HTTP. Chaque
// page fait ses vérifications AVANT le squelette (accès, rôle, module, filtres) : sans session, ou avec le mot de passe
// seulement (aal1), une VRAIE redirection 307 vers la connexion ; une fiche ou un filtre inconnus, un VRAI 404 ; un
// export envoyé d'un autre site, un 403. Le statut est lu sur la première réponse de la chaîne, pas après une
// redirection faite par le navigateur. Comptes : tableau-pasteur@ (pasteur de Montréal, modules Présences et Dons).
const BASE = "http://vdh.localhost:3000";
const PAGES_LOURDES = ["/admin", "/admin/fideles", "/admin/pointage", "/admin/dons"];

async function premiereReponse(page: Page, adresse: string) {
  const finale = await page.goto(adresse);
  let requete = finale?.request() ?? null;
  while (requete?.redirectedFrom()) requete = requete.redirectedFrom();
  const premiere = requete ? await requete.response() : null;
  return { statut: premiere?.status(), lieu: premiere?.headers()["location"] };
}

test("sans session : 307 vers la connexion, avant tout squelette", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "une fois suffit");
  for (const chemin of PAGES_LOURDES) {
    const { statut, lieu } = await premiereReponse(page, `${BASE}${chemin}`);
    expect(statut, chemin).toBe(307);
    expect(lieu, chemin).toMatch(/\/admin\/connexion/);
  }
});

test("mot de passe seulement (aal1) : 307 vers la connexion", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "une fois suffit");
  await etapeMotDePasse(page, "tableau-pasteur@test.local");
  await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible({
    timeout: 10_000,
  });
  for (const chemin of PAGES_LOURDES) {
    const { statut, lieu } = await premiereReponse(page, `${BASE}${chemin}`);
    expect(statut, chemin).toBe(307);
    expect(lieu, chemin).toMatch(/\/admin\/connexion/);
  }
});

test("connecté : 200 puis le contenu ; une fiche ou un filtre inconnus, un vrai 404", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "une fois suffit");
  await seConnecterAdmin(page, "tableau-pasteur@test.local");
  const titres: Record<string, string> = {
    "/admin": "Tableau de bord",
    "/admin/fideles": "Fidèles",
    "/admin/pointage": "Pointage accueil",
    "/admin/dons": "Dons",
  };
  for (const chemin of PAGES_LOURDES) {
    const { statut } = await premiereReponse(page, `${BASE}${chemin}`);
    expect(statut, chemin).toBe(200);
    // Le contenu arrive après le squelette, dans la même réponse
    await expect(
      page.getByRole("main").getByRole("heading", { level: 1, name: titres[chemin] }),
      chemin,
    ).toBeVisible();
    await expect(page.locator("[data-chargement]"), chemin).toHaveCount(0);
  }
  for (const chemin of [
    "/admin/fideles/00000000-0000-4000-8000-000000000000",
    "/admin/pointage?culte=pas-un-identifiant",
  ]) {
    const { statut } = await premiereReponse(page, `${BASE}${chemin}`);
    expect(statut, chemin).toBe(404);
  }
});

// Un vrai formulaire, envoyé par le navigateur depuis une page d'une AUTRE origine : le navigateur pose lui-même
// l'en-tête Origin, comme le ferait un site malveillant. Lot R7 : la page est servie par le test, pas par notre serveur ;
// sinon elle porterait notre politique de sécurité du contenu (form-action 'self'), qui bloquerait l'envoi avant le
// serveur, alors qu'un vrai site malveillant n'a pas notre politique. C'est le refus du SERVEUR qu'on vérifie ici.
test("export envoyé d'un autre site : 403", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "une fois suffit");
  await page.route("http://autre-site.localhost:3000/", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<form method="post" action="${BASE}/admin/exports/dons">
         <input name="du" value="2026-11-01"><input name="au" value="2026-11-26">
         <button type="submit">Envoyer</button>
       </form>`,
    }),
  );
  await page.goto("http://autre-site.localhost:3000/");
  const [reponse] = await Promise.all([
    page.waitForResponse((r) => r.url() === `${BASE}/admin/exports/dons`),
    page.getByRole("button", { name: "Envoyer" }).click(),
  ]);
  expect(reponse.request().headers()["origin"]).toBe("http://autre-site.localhost:3000");
  expect(reponse.status()).toBe(403);
});
