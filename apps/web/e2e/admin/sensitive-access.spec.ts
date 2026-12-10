import { expect, test } from "../fixtures";
import { menuAdmin, seConnecterAdmin } from "./aides";
import { MAILPIT, type Message } from "../mailpit";
const BASE = "http://vdh.localhost:3000",
  member = "ae000000-0000-4000-8000-000000000009";
test("accès particuliers : principal seulement, formulaire responsive", async ({ page }, info) => {
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto(`${BASE}/admin/acces-particuliers`, { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("region", { name: "Accorder une délégation", exact: true });
  await expect(panel.getByLabel("Personne bénéficiaire")).toBeVisible();
  // Sur la ligne du trésorier du jeu de test : un autre test (rôles) peut nommer un second trésorier en parallèle
  await expect(
    page
      .getByRole("listitem", { name: "Trésorier Test" })
      .getByText("Rôle : trésorier, dons nominatifs", { exact: true }),
  ).toBeVisible();
  if (info.project.name === "desktop") {
    await expect(panel).toHaveScreenshot("acces-particuliers.png");
    await page.setViewportSize({ width: 360, height: 874 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );
    expect(
      await panel
        .getByLabel("Motif de l’accord")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(16);
    for (const button of await panel.getByRole("button").all())
      expect(
        await button.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
    await expect(panel).toHaveScreenshot("acces-particuliers-mobile.png");
  }
  await (
    await menuAdmin(page)
  )
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/connexion`);
  await seConnecterAdmin(page, "superadmin@test.local");
  const response = await page.goto(`${BASE}/admin/acces-particuliers`, {
    waitUntil: "domcontentloaded",
  });
  expect(response?.status()).toBe(404);
  await expect(page.getByLabel("Personne bénéficiaire")).toHaveCount(0);
});

test("délégation : le département lit les notes sans ouvrir les fiches, puis perd l’accès au retrait", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "écritures partagées sur un seul appareil");
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" });
  const note = page.getByRole("region", { name: "Notes pastorales confidentielles", exact: true }),
    body = `Note déléguée fictive ${Date.now()}`;
  await note.getByLabel("Nouvelle note confidentielle").fill(body);
  await note.getByRole("button", { name: "Enregistrer la note", exact: true }).click();
  await expect(note.getByRole("status")).toHaveText("La note a été enregistrée.");
  const readerContext = await browser.newContext(),
    reader = await readerContext.newPage();
  const reason = `Remplacement pastoral (fictif) ${Date.now()}`;
  try {
    await seConnecterAdmin(reader, "departement@test.local");
    expect(
      (
        await reader.goto(`${BASE}/admin/notes-confidentielles`, { waitUntil: "domcontentloaded" })
      )?.status(),
    ).toBe(404);
    await page.goto(`${BASE}/admin/acces-particuliers`, { waitUntil: "domcontentloaded" });
    const form = page.getByRole("region", { name: "Accorder une délégation", exact: true }),
      since = Date.now();
    await form.getByLabel("Personne bénéficiaire").selectOption({ label: "Département Test" });
    await form.getByLabel("Motif de l’accord").fill(reason);
    await form.getByRole("button", { name: "Accorder la lecture", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Le changement a été enregistré et les avis ont été envoyés.",
    );
    await expect
      .poll(
        async () => {
          const payload = (await (await fetch(`${MAILPIT}/messages`)).json()) as {
            messages: Message[];
          };
          const messages = payload.messages.filter(
            (m) =>
              Date.parse(m.Created) >= since - 1000 &&
              m.Subject.startsWith("Modification d’un accès particulier"),
          );
          return [...new Set(messages.flatMap((m) => m.To.map((to) => to.Address)))].sort();
        },
        { timeout: 15000 },
      )
      .toEqual(["departement@test.local", "pasteur@test.local"]);
    await reader.goto(`${BASE}/admin/notes-confidentielles?fiche=${member}`, {
      waitUntil: "domcontentloaded",
    });
    const view = reader.getByRole("region", {
      name: "Notes pastorales confidentielles",
      exact: true,
    });
    await expect(view.getByLabel("Nouvelle note confidentielle")).toHaveCount(0);
    await expect(view).toHaveScreenshot("notes-deleguees.png");
    await view.getByRole("button", { name: "Consulter les notes", exact: true }).click();
    await expect(view.getByText(body, { exact: true })).toBeVisible();
    expect(
      (
        await reader.goto(`${BASE}/admin/fideles/${member}`, { waitUntil: "domcontentloaded" })
      )?.status(),
    ).toBe(404);
    const grant = page
      .getByRole("listitem", { name: "Département Test", exact: true })
      .filter({ hasText: reason });
    await grant.getByRole("button", { name: "Retirer la délégation", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Le changement a été enregistré et les avis ont été envoyés.",
    );
    await expect(grant.getByText("Délégation retirée", { exact: true })).toBeVisible();
    expect(
      (
        await reader.goto(`${BASE}/admin/notes-confidentielles?fiche=${member}`, {
          waitUntil: "domcontentloaded",
        })
      )?.status(),
    ).toBe(404);
    await expect(reader.getByText(body, { exact: true })).toHaveCount(0);
  } finally {
    await readerContext.close();
    // Même si une assertion échoue après l’accord, laisser la délégation révoquée.
    await page.goto(`${BASE}/admin/acces-particuliers`, { waitUntil: "domcontentloaded" });
    const revoke = page
      .getByRole("listitem", { name: "Département Test", exact: true })
      .filter({ hasText: reason })
      .getByRole("button", { name: "Retirer la délégation", exact: true });
    if (await revoke.count()) await revoke.click();
  }
});
