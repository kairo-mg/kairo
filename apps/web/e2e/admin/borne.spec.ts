import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// Lot D4 · La borne d'accueil en plein écran (planche « pointage », tablette). Lecture seule : un pointage ici
// changerait les présences que vérifie pointage.spec.ts en même temps (le toucher est testé dans
// tests/borne-actions.test.ts, et la base par les tests pgTAP du pointage hors ligne).
const BASE = "http://vdh.localhost:3000";

test("accueil : la borne s'ouvre depuis le pointage, en plein écran, avec la recherche et des cartes de 44 px", async ({
  page,
}) => {
  await seConnecterAdmin(page, "accueil@test.local");
  await page.goto(`${BASE}/admin/pointage`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Ouvrir la borne d'accueil (plein écran)" }).click();
  await expect(page).toHaveURL(/\/admin\/pointage\/borne\?culte=/);
  await expect(page.getByRole("heading", { level: 1, name: /^Pointage · / })).toBeVisible();
  await expect(page.getByTestId("borne-total")).toHaveText(/^\d+$/);

  // L'écran couvre le gabarit : le menu de l'administration n'est plus touchable
  const borne = page.getByRole("heading", { level: 1, name: /^Pointage · / });
  const menu = page.getByRole("navigation", { name: "Administration" });
  if (await menu.isVisible()) {
    const point = await borne.boundingBox();
    expect(point).not.toBeNull();
    expect(
      await page.evaluate(
        ([x, y]) => document.elementFromPoint(x!, y!)?.closest("nav") === null,
        [point!.x + 2, point!.y + 2],
      ),
    ).toBe(true);
  }

  // Les cartes : une par personne, 44 px au moins (règle 15), et la recherche filtre
  const cartes = page.getByRole("button", { name: /^(Pointer .+|.+ : présent)$/ });
  await expect(cartes.first()).toBeVisible();
  expect((await cartes.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByLabel("Rechercher un nom").fill("Pasteur Test");
  await expect(cartes).toHaveCount(1);
  await page.getByLabel("Rechercher un nom").fill("zzz-personne");
  await expect(page.getByText("Aucun nom ne correspond.")).toBeVisible();

  // Aucun débordement de 768 à 1 024 px
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }

  // Quitter ramène au pointage
  await page.getByRole("link", { name: "Quitter la borne" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pointage accueil" })).toBeVisible();
});

test("la borne : refusée au média, même par adresse directe", async ({ page }) => {
  await seConnecterAdmin(page, "media@test.local");
  expect(
    (await page.goto(`${BASE}/admin/pointage/borne`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
});
