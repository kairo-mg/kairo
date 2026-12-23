import type { Page } from "@playwright/test";
import { qrToken, qrWindow, signEntryCookie } from "../../../../packages/core/src/qr";
import { expect, test } from "../fixtures";
import { dernierCourriel } from "../mailpit";
import { seConnecterAdmin } from "./aides";

const SECRET = "kairo-local-qr-secret-de-test-0123456789";
const SCOPE = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };

test("sans scan de culte : le scanner et « Ma carte », aucune confirmation accessible", async ({
  page,
}) => {
  await seConnecterAdmin(page, "media@test.local");
  await page.goto("http://vdh.localhost:3000/presence", { waitUntil: "domcontentloaded" });
  // Lot E1 · L'écran de la planche : deux onglets ; rien n'a expiré, puisque rien n'a été scanné
  await expect(page.getByRole("tab", { name: "Scanner le code" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("Visez le code affiché à l’entrée")).toBeVisible();
  await expect(page.getByText("Ce code a expiré", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Je suis présent", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // La caméra refusée : un message utile, et la carte comme solution de repli
  await page.evaluate(() =>
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        throw new DOMException("Refus fictif", "NotAllowedError");
      },
    }),
  );
  await page.getByRole("button", { name: "Ouvrir la caméra" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "La caméra n’est pas disponible",
  );

  // « Ma carte » : le QR personnel de la carte de l'application
  await page.getByRole("tab", { name: "Ma carte" }).click();
  await page.getByRole("button", { name: "Afficher ma carte" }).click();
  await expect(page.getByRole("img", { name: "Code QR de votre carte de présence" })).toBeVisible();
});

test("confirmation, double scan et expiration pendant la saisie", async ({
  page,
  context,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "modifie les données partagées sur un seul appareil");
  test.slow();
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto("http://vdh.localhost:3000/admin/cultes", { waitUntil: "domcontentloaded" });
  const name = "Scan (fictif)";
  const service = await createService(page, name);
  const types = page.getByRole("heading", { name: "Types de cultes", exact: true }).locator("..");
  const scope = { ...SCOPE, service };
  const scan = async () =>
    page.goto(
      `http://vdh.localhost:3000/c/saint-hyacinthe?service=${service}&t=${await qrToken(SECRET, scope, qrWindow(Date.now()))}`,
      { waitUntil: "domcontentloaded" },
    );
  try {
    const loginContext = await browser.newContext();
    try {
      const newcomer = await loginContext.newPage();
      await newcomer.goto(
        `http://vdh.localhost:3000/c/saint-hyacinthe?service=${service}&t=${await qrToken(SECRET, scope, qrWindow(Date.now()))}`,
        { waitUntil: "domcontentloaded" },
      );
      await newcomer.getByRole("link", { name: "Oui, me connecter" }).click();
      const since = Date.now();
      await newcomer.getByLabel("Courriel").fill("tresorier@test.local");
      await newcomer.getByRole("button", { name: "Recevoir mon code" }).click();
      await expect(newcomer.getByLabel("Code de connexion")).toBeVisible();
      const mail = await dernierCourriel("tresorier@test.local", since);
      expect(mail).not.toBeNull();
      await newcomer.getByLabel("Code de connexion").fill(mail!.code);
      await newcomer.getByRole("button", { name: "Me connecter", exact: true }).click();
      await expect(newcomer).toHaveURL("http://vdh.localhost:3000/presence");
      await expect(
        newcomer.getByRole("button", { name: "Je suis présent", exact: true }),
      ).toBeVisible();
    } finally {
      await loginContext.close();
    }
    await scan();
    await expect(page).toHaveURL("http://vdh.localhost:3000/presence");
    await expect(page.getByRole("button", { name: "Je suis présent", exact: true })).toBeVisible();
    // La preuve expire entre lecture et envoi : aucune écriture ne doit être acceptée.
    await context.addCookies([
      {
        name: "kairo-entree",
        value: await signEntryCookie(
          SECRET,
          { ...scope, scannedAt: Date.now() - 21 * 60000 },
          Date.now() - 21 * 60000,
        ),
        domain: "vdh.localhost",
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await page.getByRole("button", { name: "Je suis présent", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Ce code a expiré");
    await scan();
    await expect(page.getByRole("button", { name: "Je suis présent", exact: true })).toBeVisible();
    await page.setViewportSize({ width: 402, height: 874 });
    await page.screenshot({ path: "tmp/captures/presence-confirmation-mobile.png" });
    await expect(page).toHaveScreenshot("presence-confirmation.png", {
      // « Mes derniers cultes » porte des dates qui changent chaque semaine
      mask: [
        page.getByTestId("service-date"),
        page.getByRole("region", { name: "Mes derniers cultes" }),
      ],
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    for (const width of [360, 768, 874]) {
      await page.setViewportSize({ width, height: 874 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const button = await page
        .getByRole("button", { name: "Je suis présent", exact: true })
        .boundingBox();
      expect(button!.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole("button", { name: "Je suis présent", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Votre présence est enregistrée. Bon culte !",
    );
    // Audit de l'app fidèle · Après le scan, jamais bloqué : un bouton ramène à l'accueil
    await expect(page.getByRole("link", { name: "Retour à l'accueil" })).toHaveAttribute(
      "href",
      "/",
    );
    await scan();
    await expect(page.getByRole("status")).toHaveText(
      "Votre présence est déjà enregistrée. Bon culte !",
    );
  } finally {
    // L'archivage conserve l'audit tout en restaurant la liste active initiale.
    await page.goto("http://vdh.localhost:3000/admin/cultes", { waitUntil: "domcontentloaded" });
    const serviceRow = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
    await serviceRow.getByText("Archiver", { exact: true }).click();
    await serviceRow.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
    const typeRow = types
      .getByRole("listitem")
      .filter({ has: page.locator(`input[value="${name}"]`) });
    await typeRow.getByText("Archiver", { exact: true }).click();
    await typeRow.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  }
});

test("un QR photographié deux minutes plus tôt est refusé", async ({ page, context }) => {
  const service = "ed000000-0000-4000-8000-000000000003";
  const token = await qrToken(SECRET, { ...SCOPE, service }, qrWindow(Date.now()) - 4);
  // Un cookie précédent valide ne doit pas masquer l'échec du nouveau scan.
  await context.addCookies([
    {
      name: "kairo-entree",
      value: await signEntryCookie(SECRET, { ...SCOPE, service }, Date.now()),
      domain: "vdh.localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto(`http://vdh.localhost:3000/c/saint-hyacinthe?service=${service}&t=${token}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce code a expiré");
  await expect(page.getByRole("link", { name: "Non, créer ma fiche" })).toHaveCount(0);
});

// Chaque scénario crée son propre culte, puis l’archive : aucun test ne dépend du pointage d’un autre.
async function createService(page: Page, name: string) {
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
  await page.goto(new URL(href!, "http://vdh.localhost:3000").href, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  return service;
}

test("autre église : confirmation explicite de passage", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop", "modifie les données partagées sur un seul appareil");
  test.slow();
  await seConnecterAdmin(page, "multi@test.local");
  await page.goto("http://vdh.localhost:3000/admin/cultes", { waitUntil: "domcontentloaded" });
  const name = "Passage (fictif)";
  const service = await createService(page, name);
  const scope = { ...SCOPE, slug: "montreal", service };
  try {
    await page.goto(
      `http://vdh.localhost:3000/c/montreal?service=${service}&t=${await qrToken(SECRET, scope, qrWindow(Date.now()))}`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      page.getByText(
        "Êtes-vous de passage à Vases d'honneur Montréal ? Votre présence y sera comptée comme visiteur.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Oui, je suis de passage", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Votre présence est enregistrée. Bon culte !",
    );
    // Lot E5 · L'accueil de l'église visitée : sa ville et ses prochains programmes
    const accueil = page.getByRole("region", { name: "Bienvenue à Vases d'honneur Montréal" });
    await expect(accueil).toBeVisible();
    await expect(accueil.getByText(/Vous êtes de passage à Montréal/)).toBeVisible();
    await expect(
      accueil.getByRole("heading", { name: "Ses prochains programmes", exact: true }),
    ).toBeVisible();
    const origin = await browser.newContext();
    try {
      const pastor = await origin.newPage();
      await seConnecterAdmin(pastor, "pasteur@test.local");
      await pastor.goto(
        "http://vdh.localhost:3000/admin/fideles/ae000001-0000-4000-8000-000000000001",
        { waitUntil: "domcontentloaded" },
      );
      await expect(
        pastor.getByRole("heading", { name: "Présences de passage", exact: true }),
      ).toBeVisible();
      await expect(pastor.getByText(/Présence à Vases d'honneur Montréal le/)).toBeVisible();
      await expect(pastor.getByText("Passage (fictif)", { exact: true })).toHaveCount(0);
    } finally {
      await origin.close();
    }
  } finally {
    await page.goto("http://vdh.localhost:3000/admin/cultes", { waitUntil: "domcontentloaded" });
    const row = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
    await row.getByText("Archiver", { exact: true }).click();
    await row.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
    const types = page.getByRole("heading", { name: "Types de cultes", exact: true }).locator("..");
    const typeRow = types
      .getByRole("listitem")
      .filter({ has: page.locator(`input[value="${name}"]`) });
    await typeRow.getByText("Archiver", { exact: true }).click();
    await typeRow.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  }
});
