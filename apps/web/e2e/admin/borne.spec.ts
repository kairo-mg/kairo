import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// Lot D4 · La borne d'accueil en plein écran (planche « pointage », tablette). Le test crée SON culte (un par
// appareil) : ses pointages ne touchent pas aux présences que vérifient les autres tests.
const BASE = "http://vdh.localhost:3000";

async function creerCulte(page: Page, nom: string): Promise<string> {
  await page.goto(`${BASE}/admin/cultes`, { waitUntil: "domcontentloaded" });
  const types = page.getByRole("heading", { name: "Types de cultes", exact: true }).locator("..");
  await types
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Ajouter le type", exact: true }) })
    .getByLabel("Nom du type")
    .fill(nom);
  await types.getByRole("button", { name: "Ajouter le type", exact: true }).click();
  const creation = page.getByRole("heading", { name: "Nouveau culte", exact: true }).locator("..");
  await creation.getByLabel("Titre", { exact: true }).fill(nom);
  await creation
    .getByRole("combobox", { name: "Type de culte", exact: true })
    .selectOption({ label: nom });
  await creation.getByLabel("Date et heure", { exact: true }).fill(
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Toronto",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .format(new Date())
      .replace(" ", "T"),
  );
  await creation.getByRole("button", { name: "Publier le culte", exact: true }).click();
  const ligne = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: nom, exact: true }) });
  const href = await ligne
    .getByRole("link", { name: "Afficher le QR de ce culte" })
    .getAttribute("href");
  return new URL(href!, BASE).searchParams.get("culte")!;
}

test("la borne : plein écran, recherche, cartes de 44 px, un toucher pointe la présence", async ({
  page,
}, info) => {
  test.slow();
  await seConnecterAdmin(page, "pasteur@test.local");
  const nom = `Borne ${info.project.name} (fictif)`;
  const culte = await creerCulte(page, nom);
  await page.goto(`${BASE}/admin/pointage?culte=${culte}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Ouvrir la borne d'accueil (plein écran)" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/pointage/borne?culte=${culte}`);
  await expect(page.getByRole("heading", { level: 1, name: `Pointage · ${nom}` })).toBeVisible();
  const total = page.getByTestId("borne-total");
  await expect(total).toHaveText("0");

  // L'écran couvre le gabarit : au point du titre, ce n'est pas le menu de l'administration
  const titre = await page
    .getByRole("heading", { level: 1, name: `Pointage · ${nom}` })
    .boundingBox();
  expect(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.closest("nav") === null,
      [titre!.x + 2, titre!.y + 2],
    ),
  ).toBe(true);

  // Les cartes : 44 px au moins (règle 15), et la recherche filtre
  const cartes = page.getByRole("button", { name: /^(Pointer .+|.+ : présent)$/ });
  await expect(cartes.first()).toBeVisible();
  expect((await cartes.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByLabel("Rechercher un nom").fill("zzz-personne");
  await expect(page.getByText("Aucun nom ne correspond.")).toBeVisible();
  await page.getByLabel("Rechercher un nom").fill("Fidèle Test");

  // Un toucher : la carte est pointée tout de suite, la base confirme, le compteur suit
  await page.getByRole("button", { name: "Pointer Fidèle Test", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Fidèle Test : présent", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(total).toHaveText("1");
  await expect(
    page.getByRole("status").filter({ hasText: "Fidèle Test est pointé." }),
  ).toBeVisible();
  await page.getByLabel("Rechercher un nom").fill("");
  await page.screenshot({ path: `tmp/captures/borne-${info.project.name}.png` });
  // Confirmé par la base : toujours présent après rechargement
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(total).toHaveText("1");
  await page.getByLabel("Rechercher un nom").fill("Fidèle Test");
  await expect(
    page.getByRole("button", { name: "Fidèle Test : présent", exact: true }),
  ).toBeVisible();

  // Aucun débordement de 768 à 1 024 px
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }

  // Quitter ramène au pointage de ce culte
  await page.getByRole("link", { name: "Quitter la borne" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pointage accueil" })).toBeVisible();
});

test("la borne : refusée au média, même par adresse directe", async ({ page }) => {
  await seConnecterAdmin(page, "media@test.local");
  expect(
    (await page.goto(`${BASE}/admin/pointage/borne`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
});
