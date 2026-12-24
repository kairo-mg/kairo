import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// Lot P4 · La sensation d'application native sur téléphone : champs à 16 px (pas de zoom de Safari), rebond vertical du téléphone (lot V1c), pas de rebond de côté,
// passage d'un écran à l'autre (template.tsx) qui ne recrée pas l'écran pour un simple changement d'onglet de « Moi »,
// barre d'onglets effacée quand le clavier est ouvert, position de défilement retrouvée au retour. Compte à part
// (seed.sql, lot P4) : natif-fidele@ (Montréal).
const BASE = "http://vdh.localhost:3000";

test("champs à 16 px au moins, rebond vertical natif, aucun rebond de côté, sans connexion", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "iphone" && info.project.name !== "android",
    "téléphones seulement",
  );
  await page.goto(`${BASE}/connexion`);
  const champ = page.getByLabel("Courriel", { exact: true });
  await expect(champ).toBeVisible();
  expect(
    await champ.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  // Lot V1c · Le rebond vertical est celui du téléphone (comme une application native) ; la page ne glisse pas de côté
  const rebond = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return { x: style.overscrollBehaviorX, y: style.overscrollBehaviorY };
  });
  expect(rebond).toEqual({ x: "none", y: "auto" });
});

test("transitions, clavier et défilement de l'espace fidèle", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone", "un compte : un seul appareil (téléphone)");
  await connecterFidele(page, "natif-fidele@test.local");
  const barre = page.getByRole("navigation", { name: "Navigation de l'application" });

  // « Moi » : changer d'onglet (?onglet=) ne recrée pas l'écran. Une marque posée sur l'élément du template
  // disparaîtrait s'il était recréé ; elle disparaît bien quand on change d'écran.
  await barre.getByRole("link", { name: "Moi" }).click();
  await expect(page).toHaveURL(`${BASE}/moi`);
  const ecran = page.locator("[data-ecran-fidele]");
  await ecran.evaluate((el) => el.setAttribute("data-essai", "meme-ecran"));
  await page.getByRole("link", { name: "Fiche", exact: true }).click();
  await expect(page).toHaveURL(`${BASE}/moi?onglet=fiche`);
  await expect(page.getByRole("link", { name: "Fiche", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(ecran).toHaveAttribute("data-essai", "meme-ecran");
  await page.getByRole("link", { name: "Enregistrés" }).click();
  await expect(page).toHaveURL(`${BASE}/moi?onglet=enregistres`);
  await expect(ecran).toHaveAttribute("data-essai", "meme-ecran");
  await barre.getByRole("link", { name: "Agenda" }).click();
  await expect(page).toHaveURL(`${BASE}/agenda`);
  await expect(ecran).not.toHaveAttribute("data-essai", "meme-ecran");

  // Les champs de « Fiche » (dont une liste) à 16 px ; le clavier ouvert efface la barre d'onglets
  await page.goto(`${BASE}/moi?onglet=fiche`);
  // Les champs arrivent après le squelette (<Suspense>) : compter avant ne trouverait rien
  await expect(page.locator("[data-chargement]")).toHaveCount(0);
  const tailles = await page
    .locator("main")
    .locator("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea")
    .evaluateAll((champs) => champs.map((c) => parseFloat(getComputedStyle(c).fontSize)));
  expect(tailles.length).toBeGreaterThan(0);
  for (const taille of tailles) expect(taille).toBeGreaterThanOrEqual(16);
  await expect(barre).toBeVisible();
  await page.locator("main input:not([type=hidden])").first().focus();
  await expect(barre).toBeHidden();
  await page.locator("main input:not([type=hidden])").first().blur();
  await expect(barre).toBeVisible();

  await page.goto(`${BASE}/moi?onglet=fiche`);
  // Lot P3 · Le contenu arrive après le squelette (<Suspense>) : la hauteur se mesure une fois qu'il est là (avant, la
  // mesure tombait parfois sur le squelette, plus court : 64 px au lieu de plus de 200)
  await expect(page.locator("[data-chargement]")).toHaveCount(0);
  // Lot R3 · L'écran défile dans son cadre ([data-defilement]), pas la page : la page n'a rien à faire défiler et ne
  // rebondit plus ; le cadre garde le rebond du téléphone sans le passer à la page. La barre d'onglets ne bouge pas.
  const cadre = page.locator("[data-defilement]");
  await expect
    .poll(() => cadre.evaluate((el) => el.scrollHeight - el.clientHeight), {
      message: "l'écran doit défiler pour ce test",
    })
    .toBeGreaterThan(200);
  expect(
    await page.evaluate(() => {
      const html = document.documentElement;
      const style = getComputedStyle(html);
      return {
        pageDefile: html.scrollHeight > html.clientHeight,
        page: style.overscrollBehaviorY,
        cadre: getComputedStyle(document.querySelector("[data-defilement]")!).overscrollBehaviorY,
      };
    }),
  ).toEqual({ pageDefile: false, page: "none", cadre: "contain" });
  const avant = await barre.boundingBox();
  await cadre.evaluate((el) => el.scrollTo(0, 200));
  await expect.poll(() => cadre.evaluate((el) => Math.round(el.scrollTop))).toBe(200);
  expect(await barre.boundingBox()).toEqual(avant);
  expect(await page.evaluate(() => Math.round(scrollY))).toBe(0);

  // Retour : la position de défilement de l'écran quitté est retrouvée (defilement.tsx) ; l'écran suivant s'ouvre en
  // haut
  await barre.getByRole("link", { name: "Église" }).click();
  await expect(page).toHaveURL(`${BASE}/eglise`);
  await expect.poll(() => cadre.evaluate((el) => Math.round(el.scrollTop))).toBe(0);
  // Même un écran court a de quoi défiler : sinon iOS ne le fait pas rebondir (vidéo du 23 décembre 2026, globals.css)
  expect(await cadre.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThanOrEqual(1);
  await page.goBack();
  await expect(page).toHaveURL(`${BASE}/moi?onglet=fiche`);
  await expect.poll(() => cadre.evaluate((el) => Math.round(el.scrollTop))).toBe(200);

  // Revue à 360 px (le plus petit téléphone visé) : aucun écran ne déborde en largeur, les onglets font 44 px
  await page.setViewportSize({ width: 360, height: 740 });
  for (const chemin of [
    "/",
    "/agenda",
    "/moi",
    "/moi?onglet=enregistres",
    "/moi?onglet=fiche",
    "/moi/reglages",
    "/moi/avis",
    "/eglise",
    "/messages",
    "/notifications",
    "/presence",
  ]) {
    await page.goto(`${BASE}${chemin}`);
    await expect(page.locator("main").first()).toBeVisible();
    const deborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(deborde, `${chemin} déborde de ${deborde} px à 360 px`).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: `tmp/captures/natif-360${chemin.replace(/[/?=]/g, "-")}.png`,
      fullPage: true,
    });
  }
  for (const hauteur of await barre
    .getByRole("link")
    .evaluateAll((liens) => liens.map((l) => l.getBoundingClientRect().height)))
    expect(hauteur).toBeGreaterThanOrEqual(44);
  await page.setViewportSize({ width: 390, height: 664 });

  // Animations réduites : rien ne bouge en changeant d'écran
  await page.emulateMedia({ reducedMotion: "reduce" });
  await barre.getByRole("link", { name: "Agenda" }).click();
  await expect(page).toHaveURL(`${BASE}/agenda`);
  expect(await ecran.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  expect(await ecran.evaluate((el) => el.getAnimations().length)).toBe(0);
});
