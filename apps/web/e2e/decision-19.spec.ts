import type { Page, Response } from "@playwright/test";
import { expect, test } from "./fixtures";

// V01-19 · Décision 19, vérifiée sur l'application RÉELLEMENT lancée (next start), pas seulement sur le proxy :
//   1. toute réponse de apps/web porte « X-Robots-Tag: noindex, nofollow », y compris les fichiers statiques
//      (qui ne passent pas par le proxy : c'est next.config.ts qui les couvre), les redirections et les erreurs ;
//   2. la page de connexion ne montre rien de l'église au-delà de son NOM et de son LOGO.
// Les tests unitaires du proxy (proxy.test.ts) couvrent déjà la page « indisponible » (503), qu'on ne peut pas
// provoquer ici sans arrêter la base.
//
// Ni l'en-tête ni le contenu ne dépendent du navigateur : ces tests tournent sur l'ordinateur seulement (projet
// « desktop » ; les projets iphone et android sont des appareils mobiles).
test.skip(({ isMobile }) => isMobile, "un seul navigateur suffit pour des en-têtes et du contenu");

const NOINDEX = "noindex, nofollow";

// Toutes les réponses de l'application pendant la visite d'une page, redirections comprises
async function visiter(page: Page, adresse: string): Promise<Response[]> {
  const reponses: Response[] = [];
  const garder = (reponse: Response) => {
    if (new URL(reponse.url()).port === "3000") reponses.push(reponse);
  };
  page.on("response", garder);
  const principale = await page.goto(adresse, { waitUntil: "networkidle" });
  page.off("response", garder);

  // Une redirection n'émet pas toujours l'événement « response » : on remonte la chaîne
  let precedente = principale?.request().redirectedFrom();
  while (precedente) {
    const reponse = await precedente.response();
    if (reponse) reponses.push(reponse);
    precedente = precedente.redirectedFrom();
  }
  return reponses;
}

test.describe("décision 19 : jamais indexée", () => {
  test("toute réponse porte X-Robots-Tag, pages, redirections, erreurs et fichiers statiques", async ({
    page,
  }) => {
    const visites: [string, number][] = [
      ["http://vdh.localhost:3000/", 200], // redirige vers /connexion
      ["http://vdh.localhost:3000/connexion", 200],
      ["http://eglise-test.localhost:3000/connexion", 200],
      ["http://vdh.localhost:3000/page-qui-n-existe-pas", 404],
      ["http://inconnu.localhost:3000/connexion", 404], // adresse inconnue
      ["http://vdh.localhost:3000/robots.txt", 404], // on ne bloque pas les robots : on leur dit de ne pas indexer
    ];

    const toutes: Response[] = [];
    for (const [adresse, statut] of visites) {
      const reponses = await visiter(page, adresse);
      const finale = reponses.find(
        (r) => r.request().frame() === page.mainFrame() && r.url() === page.url(),
      );
      expect(finale?.status(), adresse).toBe(statut);
      toutes.push(...reponses);
    }

    // Garde-fou : la visite a bien chargé une redirection et chaque sorte de fichier statique. Sans lui, le test
    // passerait sans rien vérifier si une page cessait de charger ses fichiers.
    const urls = toutes.map((r) => r.url());
    expect(
      toutes.some((r) => r.status() === 307 || r.status() === 308),
      "une redirection",
    ).toBe(true);
    expect(
      urls.some((u) => /\/_next\/static\/.+\.js$/.test(u)),
      "un fichier JavaScript",
    ).toBe(true);
    expect(
      urls.some((u) => /\/_next\/static\/.+\.css$/.test(u)),
      "une feuille de style",
    ).toBe(true);
    expect(
      urls.some((u) => /\/_next\/static\/.+\.woff2$/.test(u)),
      "une police",
    ).toBe(true);

    for (const reponse of toutes) {
      expect(reponse.headers()["x-robots-tag"], `${reponse.status()} ${reponse.url()}`).toBe(
        NOINDEX,
      );
    }
  });
});

test.describe("décision 19 : la connexion ne dit rien de l'église au-delà de son nom et de son logo", () => {
  test("Vases d'honneur : seulement les textes prévus", async ({ page }) => {
    await page.goto("http://vdh.localhost:3000/connexion");

    // Le texte VISIBLE est exactement celui de fr.json, avec le nom de la communauté : rien de plus
    const visible = (await page.locator("body").innerText())
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    expect(visible).toEqual([
      "Se connecter",
      "Utilisez le compte créé dans votre église Vases d'honneur.",
      "Nous vous envoyons un code de connexion par courriel.",
      "Courriel",
      "Recevoir mon code",
      "Pour protéger chacun, l'application n'indique jamais si un courriel est déjà inscrit.",
      // Lot E4 · le mot de passe facultatif (rien sur l'église ; autorisé par Melki le 1er décembre 2026)
      "Me connecter avec mon mot de passe",
      // Pages de connexion (4 déc. 2026) · rien sur l'église : comment s'inscrire, et le pied de page légal
      "Pas encore inscrit ? Scannez le code affiché à l'entrée de l'église.",
      // Aide à la connexion (28 déc. 2026, demandée par Melki) · un lien, rien sur l'église
      "Aide",
      "Confidentialité",
      "Conditions d'utilisation",
      "Propulsé par Kaïro",
    ]);
    // Une seule image : le logo
    await expect(page.getByRole("img")).toHaveCount(1);
    await expect(page.getByRole("img")).toHaveAccessibleName("Logo de Vases d'honneur");
  });

  test("le code HTML ne contient aucune autre information sur l'église", async ({ page }) => {
    const reponse = await page.goto("http://vdh.localhost:3000/connexion");
    const html = (await reponse?.text()) ?? "";
    expect(html).toContain("Vases d&#x27;honneur"); // garde-fou : on lit bien la page de l'église

    // Ce que la base sait de l'église et qui ne doit JAMAIS sortir par cette page (données de test, seed.sql) :
    // l'église locale, sa ville, ses identifiants internes, ses territoires.
    // (Pas le fuseau : la page en contient un, celui du SERVEUR, que next-intl prend faute de réglage. Voir la fiche.)
    const interdits = [
      "Saint-Hyacinthe", // nom de l'église locale et de sa ville
      "saint-hyacinthe", // son identifiant lisible
      "0c000000-0000-4000-8000-000000000001", // son identifiant interne
      "0e000000-", // les territoires
      "Québec",
      "Amérique du Nord",
      "Église test", // une AUTRE communauté
    ];
    for (const interdit of interdits) {
      expect(html, `la page ne doit pas contenir « ${interdit} »`).not.toContain(interdit);
    }
  });
});
