import { expect, test } from "../fixtures";
import { menuAdmin, seConnecterAdmin } from "./aides";
import { dernierCourriel } from "../mailpit";
const BASE = "http://vdh.localhost:3000";
test("absences : formulaire lisible et notifications limitées au responsable", async ({
  page,
}, info) => {
  await seConnecterAdmin(page, "tribu@test.local");
  await page.goto(`${BASE}/absences`, { waitUntil: "domcontentloaded" });
  const form = page.getByRole("region", { name: "Mes dates d’absence", exact: true });
  await expect(form.getByLabel("Premier jour inclus")).toBeVisible();
  if (info.project.name === "desktop") {
    await expect(form).toHaveScreenshot("absence-form.png");
    await page.setViewportSize({ width: 360, height: 874 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    expect(
      await form
        .getByLabel("Premier jour inclus")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(16);
    for (const button of await form.getByRole("button").all())
      expect(
        await button.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
    await expect(form).toHaveScreenshot("absence-form-mobile.png");
  }
  await page.goto(`${BASE}/admin/alertes`, { waitUntil: "domcontentloaded" });
  const notices = page.getByRole("region", { name: "Mes notifications de suivi", exact: true });
  await expect(notices.getByRole("heading", { name: "Fidèle Test", exact: true })).toBeVisible();
  await expect(
    notices.getByText("Alerte clôturée après réévaluation.", { exact: true }),
  ).toBeVisible();
  await expect(notices.getByRole("link", { name: "Ouvrir la fiche" })).toHaveAttribute(
    "href",
    "/admin/fideles/ae000000-0000-4000-8000-000000000009",
  );
  if (info.project.name === "desktop")
    await expect(notices).toHaveScreenshot("absence-notifications-mobile.png");
  await (
    await menuAdmin(page)
  )
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/connexion`);
  await seConnecterAdmin(page, "superadmin@test.local");
  expect(
    (await page.goto(`${BASE}/admin/alertes`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
});
// connexion@ : aucun autre test ne lui demande de code (un nouveau code remplace le précédent, voir connexion-code.spec.ts)
test("absence : le fidèle déclare puis annule ses dates", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "écritures partagées sur ordinateur seulement");
  await page.goto(`${BASE}/connexion`);
  await page.getByLabel("Courriel", { exact: true }).fill("connexion@test.local");
  const since = Date.now();
  await page.getByRole("button", { name: "Recevoir mon code", exact: true }).click();
  const mail = await dernierCourriel("connexion@test.local", since);
  expect(mail).not.toBeNull();
  await page.getByLabel("Code de connexion").fill(mail!.code);
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/`);
  // V06-01 : « Signaler une absence ou un voyage » est dans « Moi »
  await page
    .getByRole("navigation", { name: "Navigation de l'application" })
    .getByRole("link", { name: "Moi" })
    .click();
  await page.getByRole("link", { name: "Signaler une absence ou un voyage", exact: true }).click();
  const history = page.getByRole("region", { name: "Mes déclarations", exact: true });
  const before = await history.getByRole("listitem").count();
  const previousIds = new Set(
    await history
      .getByRole("listitem")
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-testid"))),
  );
  let createdId: string | undefined;
  // Les dates civiles restent inchangées quel que soit le fuseau du navigateur.
  const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Type d’absence").selectOption("travel");
  await page.getByLabel("Premier jour inclus").fill(day);
  await page.getByLabel("Dernier jour inclus").fill(day);
  try {
    await page.getByRole("button", { name: "Signaler ces dates", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Votre changement a été enregistré.");
    await expect(history.getByRole("listitem")).toHaveCount(before + 1);
    const ids = await history
      .getByRole("listitem")
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-testid")));
    createdId = ids.find((id): id is string => id !== null && !previousIds.has(id));
    expect(createdId).toBeDefined();
    const row = history.getByTestId(createdId!);
    await expect(row.getByText("Voyage", { exact: true })).toBeVisible();
    await row.getByRole("button", { name: "Annuler cette déclaration", exact: true }).click();
    await expect(history.getByRole("listitem")).toHaveCount(before);
  } finally {
    // Le nettoyage ne touche que la déclaration créée par ce passage.
    if (createdId) {
      const remaining = history.getByTestId(createdId);
      if (await remaining.count())
        await remaining
          .getByRole("button", { name: "Annuler cette déclaration", exact: true })
          .click();
    }
  }
});
