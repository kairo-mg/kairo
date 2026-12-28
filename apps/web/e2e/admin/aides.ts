import type { Browser, Page } from "@playwright/test";
import { expect } from "../fixtures";
import { codeTotp } from "../totp";

// Aides des parcours de l'administration (V02-11 : toute l'administration exige la double authentification).
// Comptes de test (seed.sql) : le mot de passe de test, et la clé TOTP fictive des comptes de l'administration.
export const MOT_DE_PASSE_TEST = "mot-de-passe-de-test-local";
export const CLE_TOTP_TEST = "KAIROTESTLOCALKAIROTESTLOCALKAIR";

// L'adresse de l'église pilote par défaut ; une autre église de test passe son origine (ex. eglise-test.localhost)
export const ORIGINE_VDH = "http://vdh.localhost:3000";

export async function etapeMotDePasse(
  page: Page,
  email: string,
  motDePasse = MOT_DE_PASSE_TEST,
  origine = ORIGINE_VDH,
) {
  // « domcontentloaded » : l'attente qui compte est celle du formulaire prêt, juste en dessous. Attendre « load » (logo,
  // police) a parfois dépassé 30 s sous WebKit, la machine chargée
  const navigationOptions = { waitUntil: "domcontentloaded" as const, timeout: 10_000 };
  try {
    await page.goto(`${origine}/admin/connexion`, navigationOptions);
  } catch (error) {
    // Une connexion locale peut rester sans réponse avant même le HTML. Une seule reprise bornée
    // évite de consommer tout le délai du test ; une erreur persistante fait toujours échouer le parcours.
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
    await page.goto(`${origine}/admin/connexion`, navigationOptions);
  }
  // Le formulaire porte data-pret une fois React chargé : sans cette attente, un clic trop tôt (machine chargée, quatre
  // appareils en parallèle) envoie le formulaire avant que l'action soit branchée
  try {
    await expect(page.locator('form[data-pret="oui"]')).toBeVisible({ timeout: 15_000 });
  } catch (error) {
    // Un chargement de fichier JavaScript peut rester en attente dans le relais local. Une seule recharge,
    // uniquement si le formulaire serveur est bien là ; la même exigence d'hydratation reste obligatoire.
    if (!(await page.getByLabel("Courriel", { exact: true }).isVisible())) throw error;
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator('form[data-pret="oui"]')).toBeVisible({ timeout: 10_000 });
  }
  await page.getByLabel("Courriel").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

// Connexion complète : mot de passe, puis code de l'application d'authentification
export async function seConnecterAdmin(
  page: Page,
  email: string,
  cle = CLE_TOTP_TEST,
  motDePasse = MOT_DE_PASSE_TEST,
  origine = ORIGINE_VDH,
) {
  // Jusqu'à trois essais. Quand un compte valide son code, Supabase Auth supprime ses AUTRES sessions encore en aal1
  // (entre le mot de passe et le code) : c'est voulu. Ici, les quatre appareils de test connectent le même compte en
  // même temps ; l'un peut couper la connexion en cours d'un autre. Une personne réelle recommencerait, comme ici.
  for (let essai = 1; ; essai++) {
    try {
      await etapeMotDePasse(page, email, motDePasse, origine);
      await expect(page.getByRole("heading", { name: "Code de vérification" })).toBeVisible({
        timeout: 10_000,
      });
      await page.getByLabel("Code", { exact: true }).fill(codeTotp(cle));
      await page.getByRole("button", { name: "Vérifier" }).click();
      await expect(page).toHaveURL(`${origine}/admin`, { timeout: 10_000 });
      return;
    } catch (erreur) {
      if (essai >= 3) throw erreur;
      // Un délai au hasard (0,3 à 1,5 s) avant de recommencer : deux tests qui se sont coupé la connexion ne
      // recommencent pas au même instant (sinon ils se recoupent à chaque essai)
      await page.waitForTimeout(300 + Math.floor(Math.random() * 1200));
    }
  }
}

// Lot R5 · Le menu de l'administration. Au téléphone (moins de 768 px), il est derrière le bouton « Menu » : on
// l'ouvre d'abord. Sur tablette et ordinateur, la colonne est toujours là : rien à faire.
export async function menuAdmin(page: Page) {
  const menu = page.getByRole("navigation", { name: "Administration" });
  const bouton = page.getByRole("button", { name: "Menu", exact: true });
  // La largeur décide, pas isVisible() : juste après la connexion, l'écran n'est pas encore dessiné
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    // Un seul appui suffit, même avant la fin du chargement
    await bouton.click();
    await expect(menu).toBeVisible({ timeout: 10_000 });
  }
  return menu;
}

// Réseau lent : une page de téléphone, avec la session de « page », dont le JavaScript n'arrive qu'après liberer()
export async function pageSansReact(browser: Browser, page: Page) {
  const contexte = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  const lente = await contexte.newPage();
  let liberer = () => {};
  const libre = new Promise<void>((resolve) => (liberer = resolve));
  await lente.route("**/_next/static/**/*.js*", async (route) => {
    await libre;
    await route.continue();
  });
  return { contexte, lente, liberer };
}
