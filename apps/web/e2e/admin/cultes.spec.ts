import { qrToken, qrWindow, signRegistrationCookie } from "../../../../packages/core/src/qr";
import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";
test.describe.configure({ mode: "serial" });

test("cultes : un écran accessible sur chaque appareil", async ({ page }) => {
  await seConnecterAdmin(page, "adjoint@test.local");
  await page.goto("http://vdh.localhost:3000/admin/cultes");
  await expect(
    page.getByRole("heading", { name: "Cultes et événements", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Types de cultes", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("créer huit occurrences, modifier un culte puis arrêter sa série", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "modifie les données partagées sur un seul appareil");
  await seConnecterAdmin(page, "superadmin@test.local");
  await page.goto("http://vdh.localhost:3000/admin/cultes");
  await page.mouse.move(900, 500);
  await expect(page).toHaveScreenshot("admin-cultes-vide.png");
  const name = "Célébration (fictif)";
  const types = page.getByRole("heading", { name: "Types de cultes", exact: true }).locator("..");
  await types
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Ajouter le type", exact: true }) })
    .getByLabel("Nom du type")
    .fill(name);
  await types.getByRole("button", { name: "Ajouter le type", exact: true }).click();
  const creation = page.getByRole("heading", { name: "Nouveau culte", exact: true }).locator("..");
  await creation.getByLabel("Titre", { exact: true }).fill(name);
  await creation
    .getByRole("combobox", { name: "Type de culte", exact: true })
    .selectOption({ label: name });
  await creation.getByLabel("Date et heure", { exact: true }).fill("2027-03-07T10:00");
  await creation.getByLabel("Lieu", { exact: true }).fill("Salle (fictif)");
  await creation.getByRole("combobox", { name: "Répétition", exact: true }).selectOption("weekly");
  await creation.getByRole("button", { name: "Publier le culte", exact: true }).click();
  const upcoming = page
    .getByRole("heading", { name: "Cultes en cours et à venir", exact: true })
    .locator("..");
  await expect(upcoming.getByRole("heading", { name, exact: true })).toHaveCount(8);
  await page.locator("#contenu").evaluate((element) => element.scrollTo(0, 0));
  await expect(page).toHaveScreenshot("admin-cultes.png");
  const first = upcoming.getByRole("listitem").first();
  await first.getByText("Modifier", { exact: true }).click();
  await first.getByLabel("Titre", { exact: true }).fill(`${name} corrigé`);
  await first.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(first.getByRole("heading", { name: `${name} corrigé`, exact: true })).toBeVisible();
  await first.getByText("Archiver", { exact: true }).click();
  await first.getByLabel("Arrêter aussi la série", { exact: false }).check();
  await first.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  await expect(upcoming.getByRole("listitem")).toHaveCount(0);
  // Le nom est unique à ce passage : l'archivage laisse l'état actif initial intact.
  const row = types.getByRole("listitem").filter({ has: page.locator(`input[value="${name}"]`) });
  await row.getByText("Archiver", { exact: true }).click();
  await row.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  await expect(types.getByRole("listitem")).toHaveCount(0);
});

test("le nouveau venu termine avec sa présence, puis peut terminer après vingt minutes sans présence", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "création de fiches : un seul appareil");
  test.slow();
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto("http://vdh.localhost:3000/admin/cultes");
  const name = `Inscription fictive ${Date.now()}`;
  const types = page.getByRole("heading", { name: "Types de cultes", exact: true }).locator("..");
  await types
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Ajouter le type", exact: true }) })
    .getByLabel("Nom du type")
    .fill(name);
  await types.getByRole("button", { name: "Ajouter le type", exact: true }).click();
  const creation = page.getByRole("heading", { name: "Nouveau culte", exact: true }).locator("..");
  await creation.getByLabel("Titre", { exact: true }).fill(name);
  await creation
    .getByRole("combobox", { name: "Type de culte", exact: true })
    .selectOption({ label: name });
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date())
    .replace(" ", "T");
  await creation.getByLabel("Date et heure", { exact: true }).fill(local);
  await creation.getByRole("button", { name: "Publier le culte", exact: true }).click();
  const row = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  const href = await row
    .getByRole("link", { name: "Afficher le QR de ce culte" })
    .getAttribute("href");
  const service = new URL(href!, "http://vdh.localhost:3000").searchParams.get("culte")!;
  const secret = "kairo-local-qr-secret-de-test-0123456789";
  const scope = {
    community: "0a000000-0000-4000-8000-000000000001",
    slug: "saint-hyacinthe",
    service,
  };
  for (const expired of [false, true]) {
    const context = await browser.newContext();
    const visitor = await context.newPage();
    if (expired) {
      const continuation = await signRegistrationCookie(
        secret,
        { ...scope, scannedAt: Date.now() - 21 * 60000 },
        Date.now() - 21 * 60000,
      );
      await context.addCookies([
        {
          name: "kairo-inscription",
          value: continuation,
          domain: "vdh.localhost",
          path: "/",
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);
      await visitor.goto("http://vdh.localhost:3000/inscription");
    } else {
      const token = await qrToken(secret, scope, qrWindow(Date.now()));
      await visitor.goto(
        `http://vdh.localhost:3000/c/saint-hyacinthe?t=${token}&service=${service}`,
      );
      await visitor.getByRole("link", { name: "Non, créer ma fiche" }).click();
      await expect
        .poll(async () =>
          (await context.cookies()).some((cookie) => cookie.name === "kairo-inscription"),
        )
        .toBe(true);
    }
    await visitor.getByLabel("Prénom", { exact: true }).fill("Présence fictive");
    await visitor.getByLabel("Nom", { exact: true }).fill("Test fictif");
    await visitor.getByRole("button", { name: "Femme", exact: true }).click();
    await visitor
      .getByLabel("Courriel ou téléphone")
      // Un numéro par passage : le même numéro n'ouvre jamais une deuxième fiche (décision 35)
      .fill(`+1438${String(Date.now()).slice(-6)}${expired ? 1 : 0}`);
    await visitor.getByLabel("Comment avez-vous connu l'église ?").selectOption("friend");
    await visitor.getByRole("button", { name: "Continuer", exact: true }).click();
    if (!expired) {
      await visitor.getByRole("switch", { name: "Inscrire aussi mes enfants" }).click();
      await visitor.getByLabel("Prénom", { exact: true }).fill("Petit (fictif)");
      await visitor.getByLabel("Date de naissance", { exact: true }).fill("2021-01-01");
      await visitor.getByLabel("Je suis le parent ou le tuteur légal", { exact: false }).check();
    }
    await visitor.getByRole("button", { name: "Continuer", exact: true }).click();
    if (!expired) {
      const childPresence = visitor.getByLabel("Petit (fictif) est présent·e", { exact: true });
      await expect(childPresence).not.toBeChecked();
      await childPresence.check();
      // Remplacer un enfant au retour ne doit jamais lui transférer une case déjà cochée.
      await visitor.getByRole("button", { name: "Retour à l'étape précédente" }).click();
      await visitor.getByRole("button", { name: "Retirer l'enfant 1" }).click();
      await visitor.getByRole("button", { name: "Ajouter un enfant" }).click();
      await visitor.getByLabel("Prénom", { exact: true }).fill("Autre (fictif)");
      await visitor.getByLabel("Date de naissance", { exact: true }).fill("2022-01-01");
      await visitor.getByRole("button", { name: "Continuer", exact: true }).click();
      const replacement = visitor.getByLabel("Autre (fictif) est présent·e", { exact: true });
      await expect(replacement).not.toBeChecked();
      await replacement.check();
    }
    await visitor
      .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
      .check();
    await visitor.getByRole("button", { name: "Créer ma fiche", exact: true }).click();
    // Décision 35 · Un numéro nouveau ouvre son espace tout de suite, comme un courriel nouveau : l'accueil, que la
    // présence ait été enregistrée ou non (les tests de la base et de l'action couvrent la présence)
    await expect(visitor).toHaveURL("http://vdh.localhost:3000/");
    expect(
      (await context.cookies()).find((cookie) => cookie.name === "kairo-inscription"),
    ).toBeUndefined();
    await context.close();
  }
  await row.getByText("Archiver", { exact: true }).click();
  await row.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  const typeRow = types
    .getByRole("listitem")
    .filter({ has: page.locator(`input[value="${name}"]`) });
  await typeRow.getByText("Archiver", { exact: true }).click();
  await typeRow.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
});
