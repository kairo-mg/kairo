import { expect, test } from "../fixtures";
import { menuAdmin, seConnecterAdmin } from "./aides";
const BASE = "http://vdh.localhost:3000",
  member = "ae000000-0000-4000-8000-000000000009";
test("visites : le pasteur adjoint consulte le journal sans accès aux notes", async ({
  page,
}, info) => {
  await seConnecterAdmin(page, "adjoint@test.local");
  await page.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("region", { name: "Visites et appels", exact: true });
  await expect(panel.getByLabel("Résumé confidentiel")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Notes pastorales confidentielles", exact: true }),
  ).toHaveCount(0);
  if (info.project.name === "desktop") {
    await expect(panel).toHaveScreenshot("journal-visites.png");
    await page.setViewportSize({ width: 360, height: 874 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    expect(
      await panel
        .getByLabel("Résumé confidentiel")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(16);
    await expect(panel).toHaveScreenshot("journal-visites-mobile.png");
  }
  await panel.getByRole("button", { name: "Consulter le journal", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Masquer le journal", exact: true }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Masquer le journal", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Masquer le journal", exact: true })).toHaveCount(
    0,
  );
});
test("visites : un responsable note un appel avec sa date et sa suite à donner", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "écriture partagée sur un seul appareil");
  await seConnecterAdmin(page, "tribu@test.local");
  await page.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("region", { name: "Visites et appels", exact: true }),
    summary = `Appel fictif ${Date.now()}`;
  await panel.getByLabel("Type de rencontre").selectOption("call");
  await panel.getByLabel("Date de la rencontre").fill("2026-11-22");
  await panel.getByLabel("Résumé confidentiel").fill(summary);
  await panel.getByLabel("Suite à donner").fill("Rappeler la semaine prochaine (fictif)");
  await panel.getByRole("button", { name: "Enregistrer le compte rendu", exact: true }).click();
  await expect(panel.getByRole("status")).toHaveText("Le compte rendu a été enregistré.");
  await expect(panel.getByLabel("Résumé confidentiel")).toHaveValue("");
  await panel.getByRole("button", { name: "Consulter le journal", exact: true }).click();
  await expect(panel.getByText(summary, { exact: true })).toBeVisible();
  // Vérifier la suite du compte rendu créé, même si une ancienne visite a le même texte.
  const recordedVisit = panel
    .getByRole("listitem")
    .filter({ has: page.getByText(summary, { exact: true }) });
  await expect(
    recordedVisit.getByText("Suite à donner : Rappeler la semaine prochaine (fictif)", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(recordedVisit).toContainText("22 novembre 2026");
  await (
    await menuAdmin(page)
  )
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/connexion`);
  await seConnecterAdmin(page, "departement@test.local");
  await page.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("region", { name: "Visites et appels", exact: true })).toHaveCount(0);
  await expect(page.getByText(summary, { exact: true })).toHaveCount(0);
});
