import type { Page } from "@playwright/test";
import { qrToken, qrWindow } from "../../../../packages/core/src/qr";
import { expect, test } from "../fixtures";
import { dernierCourriel } from "../mailpit";
import { seConnecterAdmin } from "./aides";
const SECRET = "kairo-local-qr-secret-de-test-0123456789";
const SCOPE = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };
const BASE = "http://vdh.localhost:3000";

test("pointage : écran autorisé à l'accueil, recherche sans données sensibles", async ({
  page,
}) => {
  await seConnecterAdmin(page, "accueil@test.local");
  await page.goto(`${BASE}/admin/pointage`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1, name: "Pointage accueil" })).toBeVisible();
  await expect(page.getByLabel("Rechercher un fidèle")).toBeVisible();
  expect(await page.locator("#contenu").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
test("pointage : le média est refusé même par adresse directe", async ({ page }) => {
  await seConnecterAdmin(page, "media@test.local");
  expect(
    (await page.goto(`${BASE}/admin/pointage`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
});

// Les écritures sont réservées au projet desktop ; les références de la tablette
// sont prises à sa taille avec ce même scénario pour garder des données isolées.
test("parent et deux enfants, foyer manuel, vraie lecture QR et carte révoquée", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "modifie des données partagées sur un seul appareil");
  test.setTimeout(180_000);
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto(`${BASE}/admin/cultes`, { waitUntil: "domcontentloaded" });
  const name = "Pointage (fictif)";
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
  const service = new URL(href!, BASE).searchParams.get("culte")!;
  // Un nom distinct évite de sélectionner une famille créée par un passage précédent.
  const parentName = `Famille ${Date.now()}`;
  const familyContext = await browser.newContext();
  const welcomeContext = await browser.newContext();
  try {
    const parent = await familyContext.newPage();
    // Entrée générique : la famille est créée sans présence, puis scanne le culte.
    await parent.goto(
      `${BASE}/c/saint-hyacinthe?t=${await qrToken(SECRET, SCOPE, qrWindow(Date.now()))}`,
      { waitUntil: "domcontentloaded" },
    );
    await parent.getByRole("link", { name: "Non, créer ma fiche" }).click();
    await parent.getByLabel("Prénom", { exact: true }).fill(parentName);
    await parent.getByLabel("Nom", { exact: true }).fill("Fictive");
    await parent.getByRole("button", { name: "Femme", exact: true }).click();
    const email = `famille-pointage-${Date.now()}@test.local`;
    await parent.getByLabel("Courriel ou téléphone").fill(email);
    await parent.getByLabel("Comment avez-vous connu l'église ?").selectOption("friend");
    await parent.getByRole("button", { name: "Continuer", exact: true }).click();
    await parent.getByRole("switch", { name: "Inscrire aussi mes enfants" }).click();
    await parent.getByLabel("Prénom", { exact: true }).fill("Enfant A (fictif)");
    await parent.getByLabel("Date de naissance", { exact: true }).fill("2020-01-01");
    await parent.getByRole("button", { name: "Ajouter un enfant" }).click();
    await parent.getByLabel("Prénom", { exact: true }).nth(1).fill("Enfant B (fictif)");
    await parent.getByLabel("Date de naissance", { exact: true }).nth(1).fill("2021-01-01");
    await parent.getByLabel("Je suis le parent ou le tuteur légal", { exact: false }).check();
    await parent.getByRole("button", { name: "Continuer", exact: true }).click();
    await parent
      .getByLabel("J'accepte que Vases d'honneur conserve ma fiche", { exact: false })
      .check();
    const since = Date.now();
    await parent.getByRole("button", { name: "Créer ma fiche", exact: true }).click();
    await expect(parent.getByLabel("Code de connexion")).toBeVisible();
    const mail = await dernierCourriel(email, since);
    expect(mail).not.toBeNull();
    await parent.getByLabel("Code de connexion").fill(mail!.code);
    await parent.getByRole("button", { name: "Me connecter", exact: true }).click();
    await expect(parent).toHaveURL(`${BASE}/`);
    const scan = () => qrToken(SECRET, { ...SCOPE, service }, qrWindow(Date.now()));
    await parent.goto(`${BASE}/c/saint-hyacinthe?service=${service}&t=${await scan()}`, {
      waitUntil: "domcontentloaded",
    });
    const first = parent.getByLabel("Enfant A (fictif) Fictive", { exact: true });
    const second = parent.getByLabel("Enfant B (fictif) Fictive", { exact: true });
    await expect(first).not.toBeChecked();
    await expect(second).not.toBeChecked();
    await first.check();
    await second.check();
    await parent.setViewportSize({ width: 402, height: 874 });
    await parent.screenshot({ path: "tmp/captures/presence-deux-enfants-mobile.png" });
    await expect(parent).toHaveScreenshot("presence-deux-enfants.png", {
      mask: [parent.getByTestId("service-date")],
    });
    await parent.getByRole("button", { name: "Je suis présent", exact: true }).click();
    await expect(parent.getByRole("status")).toHaveText(
      "Votre présence est enregistrée. Bon culte !",
    );
    await parent.goto(`${BASE}/c/saint-hyacinthe?service=${service}&t=${await scan()}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(parent.getByRole("status")).toContainText("déjà enregistrée");

    const welcome = await welcomeContext.newPage();
    await seConnecterAdmin(welcome, "accueil@test.local");
    await welcome.goto(
      `${BASE}/admin/pointage?culte=${service}&q=${encodeURIComponent(parentName)}`,
      {
        waitUntil: "domcontentloaded",
      },
    );
    await welcome.getByRole("link", { name: `${parentName} Fictive`, exact: true }).click();
    const registeredFamily = welcome
      .locator("form")
      .filter({ has: welcome.getByRole("heading", { name: "Membres du foyer", exact: true }) });
    await expect(registeredFamily.getByRole("checkbox")).toHaveCount(3);
    for (const checkbox of await registeredFamily.getByRole("checkbox").all()) {
      await expect(checkbox).toBeChecked();
      await expect(checkbox).toBeDisabled();
    }

    await welcome.goto(`${BASE}/admin/pointage?culte=${service}&q=Fidèle`, {
      waitUntil: "domcontentloaded",
    });
    await welcome.getByRole("link", { name: "Fidèle Test", exact: true }).click();
    const family = welcome
      .locator("form")
      .filter({ has: welcome.getByRole("heading", { name: "Membres du foyer", exact: true }) });
    await expect(family.getByText("Enfant Test", { exact: true })).toBeVisible();
    await expect(welcome.getByText(/7 ans|2019-/)).toHaveCount(0);
    await welcome.setViewportSize({ width: 1058, height: 738 });
    await expect(welcome).toHaveScreenshot("pointage-foyer.png");
    await family.getByRole("button", { name: "Pointer tout le foyer", exact: true }).click();
    await expect(family.getByRole("status")).toHaveText("Présence enregistrée. Bon culte !");

    await welcome.goto(`${BASE}/admin/fideles/ae000000-0000-4000-8000-000000000008`, {
      waitUntil: "domcontentloaded",
    });
    await welcome.getByRole("button", { name: "Préparer une nouvelle carte" }).click();
    const image = welcome.getByRole("img", { name: "Code QR personnel pour le pointage" });
    await expect(image).toBeVisible();
    const revoked = await image.getAttribute("src");
    await welcome.getByRole("button", { name: "Préparer une nouvelle carte" }).click();
    await expect(image).not.toHaveAttribute("src", revoked!);
    const valid = await image.getAttribute("src");
    await welcome.goto(`${BASE}/admin/pointage?culte=${service}&q=Média`, {
      waitUntil: "domcontentloaded",
    });
    await welcome.getByText("Scanner une carte QR", { exact: true }).click();
    await fakeCamera(welcome, revoked!);
    await welcome.getByRole("button", { name: "Activer la caméra", exact: true }).click();
    // Garder la vidéo visible : Chromium peut suspendre les images d’une caméra hors écran.
    await welcome
      .getByLabel("Aperçu de la caméra pour lire la carte")
      .evaluate((element) => element.scrollIntoView({ block: "center" }));
    // Le décodage de l'image par la bibliothèque QR se fait dans le navigateur, image après image : sous la charge de la
    // suite complète (trois navigateurs, le serveur et la base sur la même machine), il dépasse parfois les 5 s par
    // défaut. Le délai suit la durée réelle de l'opération ; ce qui est vérifié ne change pas.
    await expect(
      welcome.getByText("Carte lue. Confirmez le pointage de son titulaire.", { exact: true }),
    ).toBeVisible({ timeout: LECTURE_CAMERA });
    expect(
      await welcome.evaluate(() =>
        (window as unknown as { checkinTestStream: MediaStream }).checkinTestStream
          .getTracks()
          .every((track) => track.readyState === "ended"),
      ),
    ).toBe(true);
    await welcome.getByRole("button", { name: "Confirmer le pointage", exact: true }).click();
    await expect(welcome.getByRole("status")).toContainText("Pointage refusé");
    await fakeCamera(welcome, valid!);
    await welcome.getByRole("button", { name: "Activer la caméra", exact: true }).click();
    await expect(
      welcome.getByRole("button", { name: "Confirmer le pointage", exact: true }),
    ).toBeVisible({ timeout: LECTURE_CAMERA });
    expect(
      await welcome.evaluate(() =>
        (window as unknown as { checkinTestStream: MediaStream }).checkinTestStream
          .getTracks()
          .every((track) => track.readyState === "ended"),
      ),
    ).toBe(true);
    await welcome.getByRole("button", { name: "Confirmer le pointage", exact: true }).click();
    await expect(welcome.getByRole("status")).toHaveText("Présence enregistrée. Bon culte !");
    // Une seconde page observe les agrégats sans rechargement lors d’une correction.
    const observer = await welcomeContext.newPage();
    await observer.goto(`${BASE}/admin/pointage?culte=${service}&q=Média`, {
      waitUntil: "domcontentloaded",
    });
    await expect(observer.getByText("Pointage hors ligne", { exact: true })).toBeVisible();
    await expect(observer.getByTestId("attendance-total")).toHaveText("6");
    await expect(observer.getByTestId("attendance-children")).toHaveText("3");
    const live = welcome.getByRole("region", { name: "Présences en direct", exact: true });
    await live.getByText("Corriger une présence", { exact: true }).click();
    const removal = live
      .locator("details")
      .filter({
        has: welcome.locator("summary").filter({ hasText: "Retirer la présence de Média Test" }),
      })
      .last();
    await removal.locator("summary").click();
    await removal.getByLabel("Motif de la correction").fill("Erreur de pointage (fictif)");
    await removal.getByRole("button", { name: "Confirmer la correction", exact: true }).click();
    await observer.bringToFront();
    await expect(observer.getByTestId("attendance-total")).toHaveText("5");
    await welcome.bringToFront();
    const restoration = live
      .locator("details")
      .filter({
        has: welcome.locator("summary").filter({ hasText: "Ajouter la présence de Média Test" }),
      })
      .last();
    await restoration.locator("summary").click();
    await restoration.getByLabel("Motif de la correction").fill("Présence vérifiée (fictif)");
    await restoration.getByRole("button", { name: "Confirmer la correction", exact: true }).click();
    await observer.bringToFront();
    await expect(observer.getByTestId("attendance-total")).toHaveText("6");
    await observer.route("**/admin/pointage**", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await expect(
      observer
        .getByRole("alert")
        .filter({ hasText: "Les présences en direct sont momentanément indisponibles" }),
    ).toBeVisible({ timeout: 10000 });
    await expect(observer.getByTestId("attendance-total")).toHaveCount(0);
    await observer.unroute("**/admin/pointage**");
    await expect(observer.getByTestId("attendance-total")).toHaveText("6", { timeout: 10000 });
    for (const width of [360, 768, 1058]) {
      await observer.setViewportSize({ width, height: 738 });
      expect(
        await observer.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await observer
          .getByRole("button", { name: "Rechercher", exact: true })
          .evaluate((element) => element.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
      if (width === 360) await expect(observer).toHaveScreenshot("pointage-mobile.png");
      if (width === 360)
        expect(
          await observer
            .getByLabel("Rechercher un fidèle")
            .evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
        ).toBeGreaterThanOrEqual(16);
    }
    await observer.close();
    await welcome.evaluate(() =>
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        configurable: true,
        value: async () => {
          throw new DOMException("Refus fictif", "NotAllowedError");
        },
      }),
    );
    await welcome.getByRole("button", { name: "Activer la caméra", exact: true }).click();
    await expect(
      welcome
        .getByRole("alert")
        .filter({ hasText: "Vous pouvez rechercher la personne par son nom" }),
    ).toContainText("Vous pouvez rechercher la personne par son nom");
    await expect(
      welcome.getByRole("heading", { name: "Pointage manuel", exact: true }),
    ).toBeVisible();
  } finally {
    await familyContext.close();
    await welcomeContext.close();
    await page.goto(`${BASE}/admin/cultes`, { waitUntil: "domcontentloaded" });
    await row.getByText("Archiver", { exact: true }).click();
    await row.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
    const typeRow = types
      .getByRole("listitem")
      .filter({ has: page.locator(`input[value="${name}"]`) });
    await typeRow.getByText("Archiver", { exact: true }).click();
    await typeRow.getByRole("button", { name: "Confirmer l’archivage", exact: true }).click();
  }
});

// La caméra est simulée, mais le décodeur traite réellement les pixels du QR émis par l'application.
// Le délai d'une lecture de carte par la caméra simulée (voir plus haut)
const LECTURE_CAMERA = 15_000;

async function fakeCamera(page: Page, source: string) {
  await page.evaluate(async (src) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d")!;
    const image = new Image();
    image.src = src;
    await image.decode();
    // Des modules sur des pixels entiers évitent de flouter le QR dans la fausse caméra.
    const svg = new DOMParser().parseFromString(atob(src.split(",")[1]!), "image/svg+xml");
    const modules = Number(svg.documentElement.getAttribute("viewBox")?.trim().split(/\s+/)[2]);
    if (!Number.isInteger(modules) || modules < 1) throw new Error("Format de QR fictif inattendu");
    const size = modules * Math.max(1, Math.floor(400 / modules));
    ctx.imageSmoothingEnabled = false;
    const paint = () => {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 640, 480);
      ctx.drawImage(image, Math.floor((640 - size) / 2), Math.floor((480 - size) / 2), size, size);
    };
    paint();
    const stream = canvas.captureStream(10);
    Object.assign(window, { checkinTestStream: stream });
    const timer = setInterval(() => {
      if (stream.getTracks().every((track) => track.readyState === "ended")) clearInterval(timer);
      else paint();
    }, 100);
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => stream,
    });
  }, source);
}
