import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// Lot F · La fluidité de l'espace fidèle : la barre du bas reste LA MÊME d'un onglet à l'autre (elle vit dans la mise
// en page, elle n'est pas redessinée), l'onglet actif suit, et l'écran arrive d'un coup, sans fondu (lot V1c : comme les
// onglets d'une application native). Compte à part (seed.sql, lot F) : fluide-fidele@ (Montréal).
const BASE = "http://vdh.localhost:3000";

test("la barre du bas reste en place d'un onglet à l'autre ; animations réduites respectées", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "iphone", "un compte : un seul appareil (téléphone)");
  await connecterFidele(page, "fluide-fidele@test.local");
  const barre = page.getByRole("navigation", { name: "Navigation de l'application" });
  // Une marque posée sur l'élément lui-même : elle disparaîtrait si la barre était redessinée
  await barre.evaluate((el) => el.setAttribute("data-essai", "meme-barre"));

  for (const [onglet, chemin] of [
    ["Agenda", "/agenda"],
    ["Moi", "/moi"],
    ["Église", "/eglise"],
    ["Accueil", "/"],
  ] as const) {
    await barre.getByRole("link", { name: onglet }).click();
    await expect(page).toHaveURL(`${BASE}${chemin}`);
    await expect(barre.getByRole("link", { name: onglet })).toHaveAttribute("aria-current", "page");
    await expect(barre).toHaveAttribute("data-essai", "meme-barre");
  }

  // L'entrée de l'écran (template.tsx) : aucun fondu ni glissement (lot V1c, remplace l'animation du lot P4)
  const entree = page.locator("[data-ecran-fidele]");
  expect(await entree.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});
