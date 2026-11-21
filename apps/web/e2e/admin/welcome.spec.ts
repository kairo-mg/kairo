import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

const BASE = "http://vdh.localhost:3000";
test("accueil : formulaire sans contact et carte imprimable", async ({ page }, info) => {
  await seConnecterAdmin(page, "accueil@test.local");
  await page.goto(`${BASE}/admin/fideles/ajouter`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Ajouter une fiche" })).toBeVisible();
  await expect(page.getByLabel("Courriel")).toHaveCount(0);
  await expect(page.getByLabel("Téléphone")).toHaveCount(0);
  if (info.project.name === "desktop") await expect(page).toHaveScreenshot("welcome-form.png");
  await page.screenshot({ path: `tmp/captures/welcome-${info.project.name}.png`, fullPage: true });
  if (info.project.name === "iphone" || info.project.name === "android") {
    await page.getByRole("link", { name: "Retour aux fidèles" }).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `tmp/captures/welcome-${info.project.name}-bottom.png`,
      fullPage: true,
    });
    await page.getByRole("heading", { name: "Ajouter une fiche" }).scrollIntoViewIfNeeded();
  }
  // La carte sur une fiche stable ; émettre révoque la précédente et conserve la trace.
  if (info.project.name !== "desktop") return;
  await page.setViewportSize({ width: 360, height: 800 });
  expect(
    await page
      .locator("#contenu")
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
  await page.screenshot({ path: "tmp/captures/welcome-360.png", fullPage: true });
  await page.getByRole("link", { name: "Retour aux fidèles" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "tmp/captures/welcome-360-bottom.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByLabel("Prénom").fill("Aînée");
  await page.getByLabel("Nom", { exact: true }).fill(`Fictive ${Date.now()}`);
  await page.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" }),
  ).toHaveCount(0);
  await page.getByLabel("La personne a entendu et accepté ce consentement.").check();
  await page.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  await page.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" }).click();
  await page.getByRole("button", { name: "Préparer une nouvelle carte" }).click();
  await expect(page.getByRole("img", { name: "Code QR personnel pour le pointage" })).toBeVisible();
  const screenCard = page.locator(".member-card-screen");
  await screenCard.scrollIntoViewIfNeeded();
  await screenCard.screenshot({ path: "tmp/captures/member-card-screen.png" });
  const card = page.locator(".member-card-print");
  await page.emulateMedia({ media: "print" });
  await expect(card).toBeVisible();
  await card.screenshot({ path: "tmp/captures/member-card-print.png" });
  const pdf = await page.pdf({
    path: "tmp/captures/member-card.pdf",
    format: "Letter",
    printBackground: true,
  });
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await expect(card).toHaveCSS("width", /323\.5/);
  await expect(page.getByRole("heading", { level: 1, includeHidden: true })).not.toBeVisible();
  await page.emulateMedia({ media: "screen" });
});

test("média : création et invitations refusées", async ({ page }) => {
  await seConnecterAdmin(page, "media@test.local");
  expect((await page.goto(`${BASE}/admin/fideles/ajouter`))?.status()).toBe(404);
  expect((await page.goto(`${BASE}/admin/fideles/inviter`))?.status()).toBe(404);
});
