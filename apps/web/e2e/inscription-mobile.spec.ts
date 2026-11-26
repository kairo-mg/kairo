import { devices } from "@playwright/test";
import { qrToken, qrWindow } from "../../../packages/core/src/qr";
import { expect, test } from "./fixtures";

// Lot P7 · P7-03 · Le premier dimanche d'un nouveau venu, sur un téléphone moyen : profil iPhone 14 (écran, agent,
// toucher) et réseau « Slow 4G » (préréglage de Chrome : 562,5 ms d'aller-retour, 1,44 Mbit/s en descente,
// 675 kbit/s en montée). Objectif des lots P : moins de 2 s du scan à l'écran d'entrée ; et le formulaire, préchargé
// pendant que la personne lit cet écran, s'affiche au toucher sans attendre le réseau.
// Le ralentissement du réseau passe par Chromium (CDP) : WebKit ne le permet pas. Le test tourne donc dans le projet
// Android (Chromium), avec le profil de l'iPhone. Un vrai iPhone reste nécessaire (modèle de demande de fusion).
// Le profil sans son moteur (WebKit) : le projet garde le sien (Chromium)
const iphone = Object.fromEntries(
  Object.entries(devices["iPhone 14"]).filter(([cle]) => cle !== "defaultBrowserType"),
);
test.use(iphone);

const CLE_TEST = "kairo-local-qr-secret-de-test-0123456789";
const VDH = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };
const SLOW_4G = {
  offline: false,
  latency: 562.5,
  downloadThroughput: (1.6e6 * 0.9) / 8,
  uploadThroughput: (750e3 * 0.9) / 8,
};

test("Slow 4G, profil iPhone : du scan à l'écran d'entrée en moins de 2 s, puis le formulaire au toucher", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "android", "Chromium seulement (ralentissement du réseau)");
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", SLOW_4G);

  const jeton = await qrToken(CLE_TEST, VDH, qrWindow(Date.now()));
  const debut = Date.now();
  await page.goto(`http://vdh.localhost:3000/c/saint-hyacinthe?t=${jeton}`, {
    waitUntil: "commit",
  });
  const creer = page.getByRole("link", { name: "Non, créer ma fiche" });
  await expect(creer).toBeVisible({ timeout: 10_000 });
  const scan = Date.now() - debut;
  expect(scan, `du scan à l'écran d'entrée : ${scan} ms`).toBeLessThan(2_000);

  // Le temps de lire l'écran (deux secondes) : le formulaire se précharge
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2_000);
  const toucher = Date.now();
  await creer.tap();
  await expect(page.getByRole("heading", { level: 1, name: "Votre fiche" })).toBeVisible();
  const formulaire = Date.now() - toucher;
  expect(formulaire, `du toucher au formulaire : ${formulaire} ms`).toBeLessThan(1_000);

  // Le clavier du téléphone (P7-02) : majuscule aux noms, rien d'automatique dans le courriel ou le téléphone
  await expect(page.getByLabel("Prénom")).toHaveAttribute("autocapitalize", "words");
  const contact = page.getByLabel("Courriel ou téléphone");
  await expect(contact).toHaveAttribute("autocapitalize", "none");
  await expect(contact).toHaveAttribute("autocorrect", "off");
  await expect(contact).toHaveAttribute("spellcheck", "false");
  await expect(contact).toHaveAttribute("enterkeyhint", "next");
});
