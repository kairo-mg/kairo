import type { Page } from "@playwright/test";
import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// Lot P3 · « L'écran n'attend jamais » ne doit pas mentir sur les codes HTTP. Les pages font leurs vérifications AVANT
// la coque et son squelette (<Suspense>) : un visiteur non connecté reçoit une VRAIE redirection 307, une personne sans
// église un VRAI 404 sur l'agenda, une adresse inconnue un 404 du proxy. Le statut est lu sur la réponse HTTP elle-même
// (la première de la chaîne), pas après une redirection faite par le navigateur.
// Le 503 (« indisponible ») est décidé par le proxy, AVANT toute page : <Suspense> ne peut pas le changer. On ne peut
// pas le provoquer ici sans couper la base ; il est couvert par les tests du proxy (proxy.test.ts, lot P1).
const BASE = "http://vdh.localhost:3000";

// La première réponse de la chaîne (avant toute redirection), et l'adresse finale
async function premiereReponse(page: Page, adresse: string) {
  const finale = await page.goto(adresse);
  let requete = finale?.request() ?? null;
  while (requete?.redirectedFrom()) requete = requete.redirectedFrom();
  const premiere = requete ? await requete.response() : null;
  return { statut: premiere?.status(), lieu: premiere?.headers()["location"], finale };
}

test("sans session : 307 vers la connexion, avant tout squelette", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "une fois suffit");
  for (const chemin of [
    "/",
    "/agenda",
    "/moi",
    "/moi?onglet=fiche",
    "/eglise",
    "/messages",
    "/notifications",
  ]) {
    const { statut, lieu } = await premiereReponse(page, `${BASE}${chemin}`);
    expect(statut, chemin).toBe(307);
    expect(lieu, chemin).toMatch(/\/connexion/);
    await expect(page).toHaveURL(/\/connexion/);
  }
});

test("adresse inconnue : 404 du proxy", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "une fois suffit");
  const { statut } = await premiereReponse(page, "http://inconnu.localhost:3000/agenda");
  expect(statut).toBe(404);
});

test("fiche sans église : l'agenda répond un vrai 404 ; l'accueil et « Moi » s'affichent", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un appareil à la fois");
  await connecterFidele(page, "sans-eglise@test.local");
  const agenda = await premiereReponse(page, `${BASE}/agenda`);
  expect(agenda.statut).toBe(404);
  for (const chemin of ["/", "/moi"]) {
    const { statut } = await premiereReponse(page, `${BASE}${chemin}`);
    expect(statut, chemin).toBe(200);
    // Le squelette a laissé la place au contenu
    await expect(page.locator("[data-chargement]")).toHaveCount(0);
  }
  await expect(page.getByText("Sans Église")).toBeVisible();
});

// Lot P5 · La santé de l'application : 200 et { etat: ok } sur l'adresse de la communauté ET sur une adresse inconnue
// (un service de surveillance l'appelle à l'adresse de Vercel) ; jamais en cache ; aucune donnée
test("santé : 200 sur toute adresse, sans donnée ni cache", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "une fois suffit");
  for (const hote of ["vdh.localhost:3000", "inconnu.localhost:3000"]) {
    const reponse = await page.goto(`http://${hote}/api/sante`);
    expect(reponse?.status(), hote).toBe(200);
    expect(await reponse?.json(), hote).toEqual({ etat: "ok" });
    expect(reponse?.headers()["cache-control"], hote).toBe("no-store");
  }
});
