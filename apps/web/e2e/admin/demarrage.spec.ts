import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V07-11 · « Démarrage de l'église » : le super admin l'ouvre depuis le menu ; la liste se coche toute seule à partir
// des données (Saint-Hyacinthe, seed.sql : le logo de la communauté est posé). Le pasteur ne la voit pas dans le menu.
// Les nombres exacts sont vérifiés par supabase/tests/church_onboarding.test.sql (les autres tests en ajoutent).
test("super admin : la liste du démarrage, sa barre et ses étapes", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  await seConnecterAdmin(page, "superadmin@test.local");
  const menu = page.getByRole("navigation", { name: "Administration" });
  await menu.getByRole("link", { name: "Démarrage de l'église" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/demarrage");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Démarrage de l'église");

  const barre = page.getByRole("progressbar", { name: "Démarrage de l'église" });
  await expect(barre).toHaveAttribute("aria-valuemin", "0");
  await expect(barre).toHaveAttribute("aria-valuemax", /^[78]$/);
  await expect(page.getByText("Nom, logo et couleurs : Fait")).toBeAttached();
  await expect(page.getByText("Posés par Kaïro pour la communauté")).toBeVisible();
  // Dans le contenu seulement : « Tribus et départements » est aussi une entrée du menu
  const contenu = page.getByRole("main");
  for (const etape of ["Cultes réguliers", "Tribus et départements", "Premier culte pointé"]) {
    await expect(contenu.getByText(etape, { exact: true })).toBeVisible();
  }
});

test("pasteur : pas de « Démarrage de l'église » dans le menu, et la page le dit", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  await seConnecterAdmin(page, "pasteur@test.local");
  const menu = page.getByRole("navigation", { name: "Administration" });
  await expect(menu.getByRole("link", { name: "Démarrage de l'église" })).toHaveCount(0);
  await page.goto("http://vdh.localhost:3000/admin/demarrage");
  await expect(page.getByText("Cette page est réservée au super admin de l'église.")).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
});
