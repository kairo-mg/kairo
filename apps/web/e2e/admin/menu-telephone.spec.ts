import { expect, test } from "../fixtures";
import { ORIGINE_VDH, pageSansReact, seConnecterAdmin } from "./aides";

// Lot R5 · Au téléphone (moins de 768 px), la colonne d'icônes laisse la place à un bouton « Menu » qui ouvre le même
// menu en panneau. Comme une boîte de dialogue : le reste de la page est inerte, Échap, le voile ou « Fermer le menu »
// referment et rendent le focus au bouton ; un lien du menu mène à son écran et ferme le panneau. Sur ordinateur et
// tablette, rien ne change. Lecture seule (aucune donnée changée).
test("téléphone : le bouton « Menu » ouvre le menu en panneau ; ordinateur : la colonne d'icônes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seConnecterAdmin(page, "pasteur@test.local");
  const menu = page.getByRole("navigation", { name: "Administration" });
  const bouton = page.getByRole("button", { name: "Menu", exact: true });
  const contenu = page.locator("#contenu");

  // Fermé : pas de colonne, un bouton assez grand pour le doigt, le nom de l'église en entier, rien ne déborde
  await expect(bouton).toBeVisible();
  await expect(bouton).toHaveAttribute("aria-expanded", "false");
  expect((await bouton.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await expect(menu).toBeHidden();
  const nomEglise = page.getByRole("banner").getByText("Vases d'honneur Saint-Hyacinthe");
  await expect(nomEglise).toBeVisible();
  expect(await nomEglise.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Ouvert : les libellés se lisent, le focus est sur « Fermer le menu », la page dessous est inerte
  await bouton.click();
  await expect(menu).toBeVisible();
  await expect(bouton).toHaveAttribute("aria-expanded", "true");
  const fermer = page.getByRole("button", { name: "Fermer le menu" });
  await expect(fermer).toBeFocused();
  await expect(menu.getByRole("link", { name: "Cultes" })).toBeVisible();
  expect(await contenu.evaluate((e) => (e as HTMLElement).inert)).toBe(true);

  // Échap ferme et rend le focus au bouton
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(bouton).toBeFocused();
  expect(await contenu.evaluate((e) => (e as HTMLElement).inert)).toBe(false);

  // Le voile ferme aussi (un toucher à droite du panneau, qui fait 288 px)
  await bouton.click();
  await expect(menu).toBeVisible();
  await page.mouse.click(350, 500);
  await expect(menu).toBeHidden();

  // Un lien du menu : son écran s'ouvre, le panneau se ferme
  await bouton.click();
  await menu.getByRole("link", { name: "Cultes" }).click();
  await expect(page).toHaveURL(`${ORIGINE_VDH}/admin/cultes`);
  await expect(page.getByRole("heading", { level: 1, name: "Cultes et événements" })).toBeVisible();
  await expect(menu).toBeHidden();
  expect(await contenu.evaluate((e) => (e as HTMLElement).inert)).toBe(false);

  // « Fermer le menu »
  await bouton.click();
  await fermer.click();
  await expect(menu).toBeHidden();
  await expect(bouton).toBeFocused();

  // Tablette (768 px) et ordinateur : la colonne d'icônes, pas de bouton « Menu »
  for (const width of [768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(menu).toBeVisible();
    await expect(bouton).toBeHidden();
  }
});

// Réseau lent : la page est affichée, mais son JavaScript n'est pas encore arrivé. L'appui ne doit pas être perdu.
test("téléphone : un appui sur « Menu » avant la fin du chargement ouvre le menu", async ({
  browser,
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  await seConnecterAdmin(page, "pasteur@test.local");
  const { contexte, lente, liberer } = await pageSansReact(browser, page);
  await lente.goto(`${ORIGINE_VDH}/admin`, { waitUntil: "commit" });
  await lente.getByRole("button", { name: "Menu", exact: true }).click();
  liberer();

  const menu = lente.getByRole("navigation", { name: "Administration" });
  await expect(menu).toBeVisible();
  await expect(lente.getByRole("button", { name: "Fermer le menu" })).toBeFocused();

  // L'adresse n'a pas changé ; une fois fermé, il le reste, même après un rechargement
  await expect(lente).toHaveURL(`${ORIGINE_VDH}/admin`);
  await lente.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await lente.reload();
  await expect(lente.getByRole("button", { name: "Menu", exact: true })).toBeVisible();
  await expect(menu).toBeHidden();
  await contexte.close();

  // Le doigt posé avant la fin du chargement, levé après
  const autre = await pageSansReact(browser, page);
  await autre.lente.goto(`${ORIGINE_VDH}/admin`, { waitUntil: "commit" });
  const bouton = autre.lente.getByRole("button", { name: "Menu", exact: true });
  await bouton.hover();
  await autre.lente.mouse.down();
  autre.liberer();
  // React prêt : le bouton ne porte plus l'attribut d'attente
  await expect(bouton).not.toHaveAttribute("popovertarget");
  await autre.lente.mouse.up();
  await expect(autre.lente.getByRole("button", { name: "Fermer le menu" })).toBeFocused();
  await autre.contexte.close();
});
