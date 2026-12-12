import type { Page } from "@playwright/test";
import { bandeau, expect, test } from "./fixtures";
import { dernierCourriel } from "./mailpit";

// V06-04, V06-08 · La cloche et le centre de notifications (message fictif du seed) ; les courriels d'annonces dans
// « Moi » ; la page de désabonnement, sans connexion.
// V06-01, V06-02, V06-03 · L'accueil de l'espace fidèle : la barre d'onglets, « Bonjour, prénom » sur une ligne, la date
// et le verset du jour (fuseau de l'église), le partage du verset. Le verset et la date changent chaque jour : ils sont
// masqués dans la capture de référence.
// Un compte par appareil (seed.sql) : un nouveau code de connexion remplace le précédent, et un même compte ne reçoit pas
// deux codes en moins d'une minute. Deux tests en parallèle sur un même compte se gêneraient.
const BASE = "http://vdh.localhost:3000";
const COMPTES = {
  desktop: { email: "accueil-fidele@test.local", prenom: "Lecteur" },
  iphone: { email: "accueil-mobile@test.local", prenom: "Lectrice" },
} as const;

async function connecter(page: Page, email: string) {
  await page.goto(`${BASE}/connexion`);
  const depuis = Date.now();
  await page.getByLabel("Courriel", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Recevoir mon code", exact: true }).click();
  const courriel = await dernierCourriel(email, depuis);
  expect(courriel).not.toBeNull();
  await page.getByLabel("Code de connexion").fill(courriel!.code);
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/`);
}

test("accueil : bonjour, verset du jour, partage, barre d'onglets", async ({
  page,
  context,
}, info) => {
  const projet = info.project.name;
  test.skip(projet !== "desktop" && projet !== "iphone", "deux appareils suffisent");
  test.slow();
  const compte = COMPTES[projet as keyof typeof COMPTES];
  await connecter(page, compte.email);
  const titre = page.getByRole("heading", { level: 1 });
  await expect(titre).toHaveText(`Bonjour, ${compte.prenom}`);
  // Sur une seule ligne
  expect(await titre.evaluate((el) => el.scrollHeight <= el.clientHeight + 2)).toBe(true);

  const verset = page.getByRole("region", { name: "Verset du jour" });
  await expect(verset).toContainText("· LSG 1910");
  await expect(verset.getByRole("button", { name: "Partager le verset" })).toBeVisible();

  const barre = page.getByRole("navigation", { name: "Navigation de l'application" });
  await expect(barre.getByRole("link", { name: "Accueil" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(barre.getByRole("link", { name: "Pointer ma présence" })).toBeVisible();
  // Les boutons de la barre font au moins 44 px (règle 15)
  for (const lien of await barre.getByRole("link").all())
    expect((await lien.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // Le prochain programme (V06-15) dépend des cultes créés par d'autres tests en parallèle : retiré de la capture
  await page.addStyleTag({
    content: '[aria-labelledby="prochain-programme"] { display: none !important; }',
  });
  // Le verset change chaque jour, et sa longueur change la hauteur de la carte : un texte fixe pour la capture (le
  // texte et la référence restent masqués). Sans cela, la référence ne vaut que pour le jour où elle a été faite.
  await verset
    .locator("p.font-serif")
    .evaluate(
      (el) =>
        (el.textContent =
          "Verset fictif de longueur fixe pour la capture de référence de l'accueil."),
    );
  await verset.locator("h2 + span").evaluate((el) => (el.textContent = "Référence 1.1 · LSG 1910"));
  await expect(page).toHaveScreenshot("accueil.png", {
    mask: [page.locator("header span").first(), verset.locator("p, span")],
  });

  if (projet === "desktop") {
    // Sans menu de partage (souvent le cas sur ordinateur) : le texte est copié dans le presse-papiers
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
    await verset.getByRole("button", { name: "Partager le verset" }).click();
    await expect(verset.getByRole("status")).toHaveText(
      "Verset copié : vous pouvez le coller dans un message.",
    );
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /^« .+ » .+ \(Louis Segond 1910\)$/,
    );
  }

  // Les onglets mènent à « Mon église » et à « Moi »
  await barre.getByRole("link", { name: "Église" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mon église" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Départements" })).toBeVisible();
  await barre.getByRole("link", { name: "Moi" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Moi" })).toBeVisible();
  await expect(barre.getByRole("link", { name: "Moi" })).toHaveAttribute("aria-current", "page");

  if (projet !== "desktop") return;
  // V06-08 · « Moi » : recevoir les annonces de son église par courriel (consentement, LCAP)
  const courriels = page.getByRole("region", { name: "Courriels d'annonces" });
  await expect(courriels).toContainText("Vous ne les recevez pas.");
  await courriels.getByRole("button", { name: "Recevoir les annonces par courriel" }).click();
  await expect(bandeau(page).getByText("Votre choix est enregistré.")).toBeVisible();
  await expect(courriels).toContainText("Vous les recevez.");

  // V06-04 · La cloche : une nouvelle notification (le message fictif du seed), puis lue
  await barre.getByRole("link", { name: "Accueil" }).click();
  await page.getByRole("link", { name: "Notifications : 1 nouvelle" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
  const notification = page
    .getByRole("listitem")
    .filter({ hasText: "Repas communautaire (fictif)" });
  await expect(notification).toContainText("Nouvelle");
  await expect(notification).toContainText("Message de l'église");
  await notification
    .getByRole("button", { name: "Marquer comme lu : Repas communautaire (fictif)" })
    .click();
  await expect(notification).not.toContainText("Nouvelle");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("link", { name: "Notifications : aucune nouvelle" })).toBeVisible();
});

test("désabonnement : un lien qui n'est pas valable reçoit une réponse claire, sans connexion", async ({
  page,
}) => {
  await page.goto(`${BASE}/desabonnement?t=pas-un-lien`, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { level: 1, name: "Se désabonner des annonces" }),
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce lien de désabonnement n'est pas valable. Vous pouvez gérer vos courriels d'annonces depuis « Moi », dans l'application.",
  );
  // Un lien bien formé mais faux : la base refuse la signature (le bouton confirme avant tout désabonnement)
  await page.goto(
    `${BASE}/desabonnement?t=ae000003-0000-4000-8000-000000000001.${"a".repeat(43)}`,
    {
      waitUntil: "domcontentloaded",
    },
  );
  await page.getByRole("button", { name: "Me désabonner" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("n'est pas valable");
});
