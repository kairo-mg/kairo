import { expect, test } from "../fixtures";
import { menuAdmin, seConnecterAdmin } from "./aides";
const BASE = "http://vdh.localhost:3000";
const member = "ae000000-0000-4000-8000-000000000009";

test("notes : consultation explicite, champs lisibles et accès refusé au super administrateur", async ({
  page,
}, info) => {
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("region", { name: "Notes pastorales confidentielles", exact: true });
  await expect(
    panel.getByRole("button", { name: "Consulter les notes", exact: true }),
  ).toBeVisible();
  if (info.project.name === "desktop") {
    await expect(panel).toHaveScreenshot("notes-pastorales.png");
    await page.setViewportSize({ width: 360, height: 874 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    expect(
      await panel
        .getByLabel("Nouvelle note confidentielle")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(16);
    for (const button of await panel.getByRole("button").all())
      expect(
        await button.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
    await expect(panel).toHaveScreenshot("notes-pastorales-mobile.png");
  }
  await panel.getByRole("button", { name: "Consulter les notes", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Masquer les notes", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Masquer les notes", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Masquer les notes", exact: true })).toHaveCount(
    0,
  );
  await (
    await menuAdmin(page)
  )
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/connexion`);
  await seConnecterAdmin(page, "superadmin@test.local");
  await page.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("region", { name: "Notes pastorales confidentielles", exact: true }),
  ).toHaveCount(0);
});

test("notes : le responsable de tribu écrit puis relit une note confidentielle fictive", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "écriture de données partagées sur un seul appareil");
  await seConnecterAdmin(page, "tribu@test.local");
  await page.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("region", { name: "Notes pastorales confidentielles", exact: true });
  const body = `Échange pastoral fictif ${Date.now()}`;
  await panel.getByLabel("Nouvelle note confidentielle").fill(body);
  await panel.getByRole("button", { name: "Enregistrer la note", exact: true }).click();
  await expect(panel.getByRole("status")).toHaveText("La note a été enregistrée.");
  await expect(panel.getByLabel("Nouvelle note confidentielle")).toHaveValue("");
  await panel.getByRole("button", { name: "Consulter les notes", exact: true }).click();
  await expect(panel.getByText(body, { exact: true })).toBeVisible();
  const response = await page.goto(`${BASE}/admin/fideles/ae000000-0000-4000-8000-000000000008`, {
    waitUntil: "domcontentloaded",
  });
  expect(response?.status()).toBe(404);
  await expect(page.getByText(body, { exact: true })).toHaveCount(0);
});
