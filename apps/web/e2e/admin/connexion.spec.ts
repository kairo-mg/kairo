import { expect, test } from "../fixtures";
import { codeTotp, codeTotpFaux } from "../totp";
import { CLE_TOTP_TEST, MOT_DE_PASSE_TEST, etapeMotDePasse, seConnecterAdmin } from "./aides";

// V02-08, V02-11, V02-17 · Connexion de l'administration (/admin/connexion), distincte de celle des fidèles :
// mot de passe, puis double authentification (exigée pour toute l'administration).
// Comptes de test (seed.sql) : mot de passe de test, clé TOTP fictive. Ce fichier est dans e2e/admin/ : il tourne aussi
// sur la tablette (règle 15).

test("la page : son nom, son logo, « Administration », sans indexation", async ({ page }, info) => {
  // « domcontentloaded » : attendre « load » a dépassé 30 s sous charge (tablette) ; la capture attend déjà les polices
  const reponse = await page.goto("http://vdh.localhost:3000/admin/connexion", {
    waitUntil: "domcontentloaded",
  });
  expect(reponse?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  await expect(page).toHaveTitle("Connexion de l'administration · Vases d'honneur");
  await expect(page.getByRole("heading", { level: 1, name: "Connexion" })).toBeVisible();
  await expect(page.getByText("Étape 1 sur 2")).toBeVisible();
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

test("pasteur : mot de passe, code de vérification, administration, déconnexion", async ({
  page,
  context,
}) => {
  await seConnecterAdmin(page, "pasteur@test.local");
  await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
  // Lot 30 : le pasteur arrive sur le tableau de bord (indicateurs de son église)
  await expect(page.getByRole("region", { name: "Indicateurs clés" })).toBeVisible();
  for (const cookie of (await context.cookies()).filter((c) => c.name.startsWith("sb-"))) {
    expect(cookie.httpOnly, cookie.name).toBe(true);
  }

  // Déjà connecté (aal2) : la page de connexion renvoie à l'administration
  await page.goto("http://vdh.localhost:3000/admin/connexion");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});

test("mot de passe seulement (aal1) : l'administration n'ouvre pas, le code est demandé", async ({
  page,
}) => {
  await etapeMotDePasse(page, "accueil@test.local");
  await expect(page.getByText("Étape 2 sur 2")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible();
  // Un lien direct vers l'administration ne contourne pas l'étape 2
  for (const chemin of ["/admin", "/admin/invitations"]) {
    await page.goto(`http://vdh.localhost:3000${chemin}`);
    await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
    await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible();
  }
});

test("mot de passe seulement (aal1) : l'API ne donne aucune fiche, même appelée directement", async ({
  page,
}) => {
  await etapeMotDePasse(page, "accueil@test.local");
  await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible({
    timeout: 10_000,
  });
  // Ce que ferait quelqu'un qui a volé le mot de passe : lire les fiches par l'API de Supabase, avec la session aal1.
  // La session est dans un cookie HttpOnly : on la reconstruit ici avec le même mot de passe, comme lui.
  const url = "http://127.0.0.1:54321";
  const cle = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  test.skip(!cle, "clé publique de la base locale absente de l'environnement du test");
  const jeton = (await (
    await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: cle!, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "accueil@test.local", password: MOT_DE_PASSE_TEST }),
    })
  ).json()) as { access_token: string };
  const fiches = (await (
    await fetch(`${url}/rest/v1/persons?select=email`, {
      headers: { apikey: cle!, Authorization: `Bearer ${jeton.access_token}` },
    })
  ).json()) as { email: string }[];
  expect(fiches.map((f) => f.email)).toEqual(["accueil@test.local"]);
});

test("code de vérification faux : refusé ; le bon ouvre l'administration", async ({
  page,
}, info) => {
  // Comptes déjà fournis par seed.sql, distincts des connexions simultanées à cette étape.
  // Supabase invalide les autres sessions aal1 du même compte après une validation MFA.
  const account = {
    iphone: "departement@test.local",
    android: "tribu@test.local",
    desktop: "multi@test.local",
    tablette: "departement@test.local",
  }[info.project.name];
  if (!account) throw new Error("Projet Playwright inconnu");
  await etapeMotDePasse(page, account);
  await page.getByLabel("Code", { exact: true }).fill(codeTotpFaux(CLE_TOTP_TEST));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Ce code n'est pas valide.",
  );
  await page.getByLabel("Code", { exact: true }).fill(codeTotp(CLE_TOTP_TEST));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
});

test("mauvais mot de passe et compte inconnu : le MÊME message", async ({ page }) => {
  await etapeMotDePasse(page, "adjoint@test.local", "pas-le-bon-mot-de-passe");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Courriel ou mot de passe incorrect.",
  );
  await etapeMotDePasse(page, `personne-${Date.now()}@test.local`);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Courriel ou mot de passe incorrect.",
  );
  // Puis la bonne connexion : elle remet le compteur d'essais à zéro (V02-17). Sans cela, relancer les tests (quatre
  // appareils, plusieurs passages) finirait par bloquer ce compte de test.
  await seConnecterAdmin(page, "adjoint@test.local");
});

test("5 essais manqués : le compte est bloqué 15 minutes, même avec le bon mot de passe (V02-17)", async ({
  page,
}, info) => {
  // Un courriel propre à ce passage et à cet appareil : un compte inconnu se bloque comme un vrai (rien n'est révélé)
  const adresse = `essais-${info.project.name}-${Date.now()}@test.local`;
  for (let essai = 1; essai <= 4; essai++) {
    await etapeMotDePasse(page, adresse, `faux-${essai}`);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "Courriel ou mot de passe incorrect.",
    );
  }
  await etapeMotDePasse(page, adresse, "faux-5");
  const bloque =
    "Trop d'essais. La connexion de ce compte est bloquée pendant 15 minutes ; le super admin de l'église est prévenu.";
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(bloque);
  await etapeMotDePasse(page, adresse, MOT_DE_PASSE_TEST);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(bloque);
});

test("fidèle sans rôle : pas d'accès, pas de session", async ({ page }) => {
  await etapeMotDePasse(page, "fidele@test.local");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce compte n'a pas accès à l'administration de Vases d'honneur.",
  );
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});

test("super admin d'une AUTRE communauté : pas d'accès ici", async ({ page }) => {
  await etapeMotDePasse(page, "superadmin-test@test.local");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce compte n'a pas accès à l'administration de Vases d'honneur.",
  );
});

test("sans session, /admin mène à la connexion de l'administration", async ({ page }) => {
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});
