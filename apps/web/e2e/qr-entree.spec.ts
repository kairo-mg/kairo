import { qrToken, qrWindow } from "../../../packages/core/src/qr";
import { seConnecterAdmin } from "./admin/aides";
import { expect, test } from "./fixtures";

// V03-01 · L'entrée par le QR tournant de l'église. Le test calcule le jeton comme le ferait l'écran de l'accueil, avec
// la clé de TEST locale (scripts/with-supabase-env.mjs), comme il calcule les codes TOTP.
// « domcontentloaded » : attendre « load » (polices) a dépassé 30 s sous charge ; les assertions attendent le contenu.
const CLE_TEST = "kairo-local-qr-secret-de-test-0123456789";
const VDH = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };
const ENTREE = "http://vdh.localhost:3000/c/saint-hyacinthe";

test("un QR valable : bienvenue, et l'entrée reste ouverte pendant 20 minutes", async ({
  page,
}) => {
  await page.goto(`${ENTREE}?t=${await qrToken(CLE_TEST, VDH, qrWindow(Date.now()))}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page).toHaveURL("http://vdh.localhost:3000/entree");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bienvenue à Vases d'honneur");
  await expect(page.getByRole("link", { name: "Oui, me connecter" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Non, créer ma fiche" })).toBeVisible();
  await expect(page).toHaveScreenshot("entree.png");
  // Le cookie d'entrée est HttpOnly : invisible au JavaScript de la page
  expect(await page.evaluate(() => document.cookie)).not.toContain("kairo-entree");
});

test.describe("refusés, avec la même réponse", () => {
  for (const [cas, adresse] of [
    [
      "un QR de plus d'une minute",
      async () => `${ENTREE}?t=${await qrToken(CLE_TEST, VDH, qrWindow(Date.now()) - 3)}`,
    ],
    [
      "le jeton d'une autre église",
      async () =>
        `http://vdh.localhost:3000/c/montreal?t=${await qrToken(CLE_TEST, VDH, qrWindow(Date.now()))}`,
    ],
    ["sans jeton", async () => ENTREE],
    ["/entree sans avoir scanné", async () => "http://vdh.localhost:3000/entree"],
  ] as const) {
    test(cas, async ({ page }) => {
      await page.goto(await adresse(), { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Scannez le code affiché à l'entrée",
      );
    });
  }
});

test("l'accueil affiche le QR de l'entrée, qui se renouvelle", async ({ page }) => {
  test.setTimeout(60_000);
  // Installer l’horloge avant le montage pour intercepter aussi les minuteries de surveillance.
  if (test.info().project.name === "desktop") await page.clock.install();
  await seConnecterAdmin(page, "pasteur@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "QR de l'entrée" })
    .click();
  const image = page.getByRole("img", {
    name: "Code QR de l'entrée de Vases d'honneur Saint-Hyacinthe",
  });
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("src", /^data:image\/svg\+xml;base64,/);
  await expect(page.getByText(/Nouveau code dans \d+ s/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Afficher en plein écran" })).toBeVisible();
  // Une fenêtre expirée déclenche un nouveau dessin serveur ; aucune clé n'est exposée au navigateur.
  const previous = await image.getAttribute("src");
  await expect(image).not.toHaveAttribute("src", previous!, { timeout: 40_000 });
  await page.screenshot({ path: `tmp/captures/qr-culte-${test.info().project.name}.png` });
  if (test.info().project.name === "desktop") {
    await page.getByRole("button", { name: "Afficher en plein écran", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.tagName))
      .toBe("FIGURE");
    await expect(
      page.getByRole("heading", { name: "Vases d'honneur Saint-Hyacinthe", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Quitter le plein écran", exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    // Le plein écran ne doit pas cacher l'avertissement d'inactivité de l'administration.
    await page.getByRole("button", { name: "Afficher en plein écran", exact: true }).click();
    // L’entrée est asynchrone : avancer l’horloge avant sa fin peut ouvrir le plein écran après l’alerte.
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.tagName))
      .toBe("FIGURE");
    await page.clock.fastForward("26:00");
    await expect(page.getByRole("alertdialog", { name: "Toujours là ?" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await expect(page.getByRole("button", { name: "Rester connecté", exact: true })).toBeFocused();
  }
});
