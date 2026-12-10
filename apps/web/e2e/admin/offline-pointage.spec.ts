import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { menuAdmin, seConnecterAdmin } from "./aides";
const BASE = "http://vdh.localhost:3000";

test("hors ligne : cinq personnes, accusé perdu, reprise persistante et purge à la déconnexion", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "modifie les données partagées sur un seul appareil");
  test.setTimeout(180000);
  await seConnecterAdmin(page, "pasteur@test.local");
  await page.goto(`${BASE}/admin/cultes`, { waitUntil: "domcontentloaded" });
  const name = "Hors ligne (fictif)";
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
  await creation.getByLabel("Date et heure", { exact: true }).fill(
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Toronto",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .format(new Date())
      .replace(" ", "T"),
  );
  await creation.getByRole("button", { name: "Publier le culte", exact: true }).click();
  const row = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  const href = await row
    .getByRole("link", { name: "Afficher le QR de ce culte" })
    .getAttribute("href");
  const service = new URL(href!, BASE).searchParams.get("culte")!;
  const context = await browser.newContext();
  const blockedContext = await browser.newContext();
  try {
    let welcome = await context.newPage();
    await seConnecterAdmin(welcome, "accueil@test.local");
    const url = `${BASE}/admin/pointage?culte=${service}`;
    await welcome.goto(url, { waitUntil: "domcontentloaded" });
    let panel = offlinePanel(welcome);
    await panel.locator("summary").first().click();
    await expect(panel.getByLabel("Rechercher dans la liste locale")).toBeVisible({
      timeout: 15000,
    });
    const prepared = await stores(welcome);
    expect(prepared.directories.length).toBe(1);
    for (const person of prepared.directories[0]!.people) {
      expect(Object.keys(person).sort()).toEqual([
        "first_name",
        "household_ids",
        "last_name",
        "person_id",
        "present",
      ]);
    }
    await context.setOffline(true);
    await expect(panel.getByTestId("offline-sync-status")).toHaveText(
      "Hors ligne · 0 pointages en attente",
    );
    await panel
      .getByRole("group", { name: "Fidèle Test", exact: true })
      .getByRole("button", { name: "Pointer le foyer hors ligne", exact: true })
      .click();
    for (const person of ["Média Test", "Trésorier Test", "Adjoint Test"]) {
      await panel
        .getByRole("group", { name: person, exact: true })
        .getByRole("button", { name: "Mettre en attente", exact: true })
        .click();
    }
    await expect(panel.getByTestId("offline-sync-status")).toHaveText(
      "Hors ligne · 5 pointages en attente",
    );
    const queued = await stores(welcome);
    expect(queued.entries).toHaveLength(5);
    expect(new Set(queued.entries.map((entry) => entry.clientId)).size).toBe(5);
    await panel.getByLabel("Rechercher dans la liste locale").fill("Fidèle Test");
    await welcome.setViewportSize({ width: 1058, height: 738 });
    await expect(panel).toHaveScreenshot("pointage-hors-ligne.png");
    for (const width of [360, 768]) {
      await welcome.setViewportSize({ width, height: 738 });
      expect(
        await welcome.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const localSearch = panel.getByLabel("Rechercher dans la liste locale");
      if (width === 360) {
        expect(
          await localSearch.evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
        ).toBeGreaterThanOrEqual(16);
        await expect(panel).toHaveScreenshot("pointage-hors-ligne-mobile.png");
      }
      for (const button of await panel.getByRole("button").all())
        expect(
          await button.evaluate((element) => element.getBoundingClientRect().height),
        ).toBeGreaterThanOrEqual(44);
    }
    await welcome.setViewportSize({ width: 1058, height: 738 });

    // Annuler la déconnexion conserve la file locale, même sans réseau.
    let logoutWarning = false;
    welcome.once("dialog", async (dialog) => {
      logoutWarning = true;
      expect(dialog.message()).toContain("Des pointages sont encore en attente");
      await dialog.dismiss();
    });
    await (
      await menuAdmin(welcome)
    )
      .getByRole("button", { name: "Se déconnecter", exact: true })
      .click();
    await expect.poll(() => logoutWarning).toBe(true);
    expect((await stores(welcome)).entries).toHaveLength(5);

    // Le serveur écrit réellement ; seul le premier accusé de réception est perdu.
    let lost = false;
    await welcome.route("**/admin/pointage**", async (route) => {
      if (
        !lost &&
        route.request().method() === "POST" &&
        route.request().postData()?.includes('"clientId"')
      ) {
        lost = true;
        const target = new URL(route.request().url());
        target.hostname = "127.0.0.1";
        let response;
        try {
          response = await route.fetch({
            url: target.toString(),
            headers: { ...route.request().headers(), host: "vdh.localhost:3000" },
            maxRedirects: 0,
          });
        } catch {
          throw new Error("Le relais HTTP local n’a pas pu exécuter le pointage fictif");
        }
        expect(response.ok()).toBe(true);
        expect(await response.text()).toContain("recorded");
        await route.abort();
      } else await route.continue();
    });
    await context.setOffline(false);
    await expect(panel.getByTestId("offline-sync-status")).toHaveText(
      "En ligne · 0 pointages en attente",
      {
        timeout: 30000,
      },
    );
    expect(lost).toBe(true);
    await expect(welcome.getByTestId("attendance-total")).toHaveText("5", { timeout: 15000 });
    expect((await stores(welcome)).entries).toHaveLength(0);
    await welcome.unroute("**/admin/pointage**");

    // La file survit à la fermeture de l’onglet, puis reprend après retour en ligne.
    await panel.getByLabel("Rechercher dans la liste locale").fill("Pasteur Test");
    await context.setOffline(true);
    await panel
      .getByRole("group", { name: "Pasteur Test", exact: true })
      .getByRole("button", { name: "Mettre en attente", exact: true })
      .click();
    await expect(panel.getByTestId("offline-sync-status")).toHaveText(
      "Hors ligne · 1 pointage en attente",
    );
    const pendingId = (await stores(welcome)).entries[0]!.clientId;
    await welcome.close();
    await context.setOffline(false);
    welcome = await context.newPage();
    await welcome.goto(url, { waitUntil: "domcontentloaded" });
    panel = offlinePanel(welcome);
    await panel.locator("summary").first().click();
    await expect(panel.getByTestId("offline-sync-status")).toHaveText(
      "En ligne · 0 pointages en attente",
      {
        timeout: 20000,
      },
    );
    await expect(welcome.getByTestId("attendance-total")).toHaveText("6", { timeout: 15000 });
    expect((await stores(welcome)).entries.some((entry) => entry.clientId === pendingId)).toBe(
      false,
    );
    await welcome.reload({ waitUntil: "domcontentloaded" });
    await expect(welcome.getByTestId("attendance-total")).toHaveText("6");

    // L’expiration de la copie locale verrouille les noms, puis une lecture autorisée peut les renouveler.
    await context.setOffline(true);
    panel = offlinePanel(welcome);
    await expect(panel.getByTestId("offline-sync-status")).toHaveText(
      "Hors ligne · 0 pointages en attente",
    );
    await welcome.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("kairo-offline-checkin", 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("directories", "readwrite");
        const request = tx.objectStore("directories").openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor) {
            cursor.update({ ...cursor.value, expiresAt: 1 });
            cursor.continue();
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });
    await welcome.evaluate(() => window.dispatchEvent(new Event("kairo:offline-changed")));
    await expect(panel.getByRole("alert")).toContainText("La liste locale est verrouillée", {
      timeout: 10000,
    });
    await expect(panel.getByLabel("Rechercher dans la liste locale")).toHaveCount(0);
    await context.setOffline(false);
    await expect(panel.getByLabel("Rechercher dans la liste locale")).toBeVisible({
      timeout: 15000,
    });

    // Un navigateur qui refuse IndexedDB garde les parcours en ligne disponibles.
    await blockedContext.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        configurable: true,
        value: {
          open() {
            throw new DOMException("Refus fictif", "SecurityError");
          },
        },
      });
    });
    const blocked = await blockedContext.newPage();
    await seConnecterAdmin(blocked, "adjoint@test.local");
    await blocked.goto(url, { waitUntil: "domcontentloaded" });
    const unavailable = offlinePanel(blocked);
    await unavailable.locator("summary").first().click();
    await expect(unavailable.getByRole("alert")).toContainText(
      "Le stockage local est indisponible",
    );
    await expect(
      blocked.getByRole("heading", { name: "Pointage manuel", exact: true }),
    ).toBeVisible();
    await (
      await menuAdmin(welcome)
    )
      .getByRole("button", { name: "Se déconnecter", exact: true })
      .click();
    await expect(welcome).toHaveURL(`${BASE}/admin/connexion`);
    expect(await stores(welcome)).toEqual({ directories: [], entries: [] });
    expect(await welcome.evaluate(() => localStorage.getItem("kairo-offline-scope"))).toBeNull();
  } finally {
    await context.close();
    await blockedContext.close();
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
function offlinePanel(page: Page) {
  return page
    .locator("details")
    .filter({ has: page.locator("summary").filter({ hasText: "Pointage hors ligne" }) })
    .first();
}
async function stores(page: Page) {
  return page.evaluate(async () => {
    // V06-17 · La déconnexion efface aussi tout le stockage de l'appareil (Clear-Site-Data) : une base absente vaut une
    // base vide. On ne la recrée jamais ici (l'application la créerait sans ses tables).
    const db = await new Promise<IDBDatabase | null>((resolve, reject) => {
      const request = indexedDB.open("kairo-offline-checkin", 1);
      request.onupgradeneeded = () => request.transaction?.abort();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        request.error?.name === "AbortError" ? resolve(null) : reject(request.error);
    });
    type Contenu = {
      directories: Array<{ people: Array<Record<string, unknown>> }>;
      entries: Array<{ clientId: string }>;
    };
    if (db === null) return { directories: [], entries: [] } satisfies Contenu;
    const get = (store: string) =>
      new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const [directories, entries] = await Promise.all([get("directories"), get("entries")]);
    db.close();
    return { directories, entries } as Contenu;
  });
}
