import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V02-12 · Le gabarit de l'administration : barre du haut, menu en barre d'icônes, « garder le menu ouvert » mémorisé,
// déconnexion. Ce fichier est dans e2e/admin/ : il tourne aussi sur la tablette (règle 15).

test("pasteur : barre du haut, menu, élément actif ; pas d'« Invitations » (réservé au super admin)", async ({
  page,
}, info) => {
  await seConnecterAdmin(page, "pasteur@test.local");
  const barre = page.getByRole("banner");
  await expect(barre).toContainText("Vases d'honneur");
  await expect(barre).toContainText("Saint-Hyacinthe");
  await expect(barre).toContainText("PT");

  const menu = page.getByRole("navigation", { name: "Administration" });
  await expect(menu.getByRole("link", { name: "Tableau de bord" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(menu.getByRole("link", { name: "Invitations" })).toHaveCount(0);
  // Une seule église : son nom, sans sélecteur (V02-13)
  await expect(barre.getByRole("combobox", { name: "Église active" })).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText(
    "Tableau de bord",
  );
  if (info.project.name === "desktop" || info.project.name === "tablette") {
    await expect(page).toHaveScreenshot("admin-gabarit-vdh.png", {
      // Le gabarit seulement : le contenu (le tableau de bord, lot 30) dépend des autres tests en parallèle
      mask: [page.getByRole("main")],
    });
  }
});

test("super admin : « Invitations » dans le menu, actif sur sa page", async ({ page }) => {
  await seConnecterAdmin(page, "superadmin@test.local");
  const menu = page.getByRole("navigation", { name: "Administration" });
  await menu.getByRole("link", { name: "Invitations" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/invitations");
  await expect(menu.getByRole("link", { name: "Invitations" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(menu.getByRole("link", { name: "Tableau de bord" })).not.toHaveAttribute(
    "aria-current",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inviter un responsable");
});

test("« garder le menu ouvert » : mémorisé après un rechargement, puis replié", async ({
  page,
}, info) => {
  await seConnecterAdmin(page, "accueil@test.local");
  const menu = page.getByRole("navigation", { name: "Administration" });
  await expect(menu).not.toHaveAttribute("data-open");

  // Le bouton est un composant client : un clic avant le chargement de React ne fait rien. On réessaie jusqu'à ce que le
  // menu change d'état (un clic arrivé trop tôt est sans effet, donc sans risque de double bascule)
  await expect(async () => {
    await menu.getByRole("button", { name: "Garder le menu ouvert" }).click({ timeout: 2_000 });
    await expect(menu).toHaveAttribute("data-open", "", { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(menu.getByRole("button", { name: "Replier le menu" })).toBeVisible();

  // Mémorisé : le serveur rend le menu ouvert dès le premier affichage
  await page.reload();
  await expect(menu).toHaveAttribute("data-open", "");
  await expect(menu.getByText("Tableau de bord")).toBeVisible();
  if (info.project.name === "desktop") {
    await expect(page).toHaveScreenshot("admin-gabarit-menu-ouvert.png", {
      // Le gabarit seulement : le contenu (le tableau de bord, lot 30) dépend des autres tests en parallèle
      mask: [page.getByRole("main")],
    });
  }

  await menu.getByRole("button", { name: "Replier le menu" }).click();
  await page.reload();
  await expect(menu).not.toHaveAttribute("data-open");
  await expect(menu.getByRole("button", { name: "Garder le menu ouvert" })).toBeVisible();
});

test("clavier : « Aller au contenu » d'abord ; le menu s'ouvre quand il a le focus", async ({
  page,
}, info) => {
  test.skip(info.project.name === "iphone", "WebKit ne donne pas le focus aux liens par Tab");
  await seConnecterAdmin(page, "media@test.local");
  // La connexion rend la main dès que l'adresse est /admin, parfois avant que la page soit chargée : un Tab trop tôt
  // partirait d'une page encore vide (cause de l'échec intermittent sous charge)
  const evitement = page.getByRole("link", { name: "Aller au contenu" });
  await page.waitForLoadState("load");
  await expect(evitement).toBeAttached();
  await page.keyboard.press("Tab");
  await expect(evitement).toBeFocused();
  // Lot G2 · puis le menu du compte (le rond aux initiales, en haut à droite), comme dans les grandes applications ;
  // ordre autorisé par Melki le 1er décembre 2026
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /^Mon compte/ })).toBeFocused();
  await page.keyboard.press("Tab");
  const tableau = page.getByRole("link", { name: "Tableau de bord" });
  await expect(tableau).toBeFocused();
  // Au focus, le libellé se voit (le menu s'élargit)
  await expect(tableau.getByText("Tableau de bord")).toHaveCSS("opacity", "1");
});

test("se déconnecter depuis le menu", async ({ page }) => {
  await seConnecterAdmin(page, "tresorier@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
  await page.goto("http://vdh.localhost:3000/admin");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});

test("deux églises : choisir l'église active ; le menu, les invitations et le nom suivent ce choix (V02-13)", async ({
  page,
}, info) => {
  // multi@test.local : super admin à Montréal, média à Saint-Hyacinthe (seed.sql)
  await seConnecterAdmin(page, "multi@test.local");
  const barre = page.getByRole("banner");
  const choix = barre.getByRole("combobox", { name: "Église active" });
  const menu = page.getByRole("navigation", { name: "Administration" });

  // Par défaut, la première par ordre alphabétique : Montréal, où il est super admin
  await expect(choix.locator("option:checked")).toHaveText("Vases d'honneur Montréal");
  await expect(menu.getByRole("link", { name: "Invitations" })).toBeVisible();
  if (info.project.name === "desktop" || info.project.name === "tablette") {
    await expect(page).toHaveScreenshot("admin-gabarit-deux-eglises.png", {
      // Le gabarit seulement : le contenu (le tableau de bord, lot 30) dépend des autres tests en parallèle
      mask: [page.getByRole("main")],
    });
  }

  // Choisir une option ne change rien tant qu'on n'a pas appuyé sur « Changer » (WCAG 3.2.2)
  await choix.selectOption({ label: "Vases d'honneur Saint-Hyacinthe" });
  await expect(menu.getByRole("link", { name: "Invitations" })).toBeVisible();
  await barre.getByRole("button", { name: "Changer" }).click();

  // Saint-Hyacinthe, où il est média : plus d'« Invitations »
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
  await expect(choix.locator("option:checked")).toHaveText("Vases d'honneur Saint-Hyacinthe");
  await expect(menu.getByRole("link", { name: "Invitations" })).toHaveCount(0);

  // Mémorisé : après un rechargement, toujours Saint-Hyacinthe
  await page.reload();
  await expect(choix.locator("option:checked")).toHaveText("Vases d'honneur Saint-Hyacinthe");

  // Un lien tapé à la main vers les invitations : l'écran suit l'église active (et la base refuserait de toute façon)
  await page.goto("http://vdh.localhost:3000/admin/invitations");
  await expect(
    page.getByText("Seul le super admin de l'église invite de nouveaux responsables."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Envoyer l'invitation" })).toHaveCount(0);

  // Retour à Montréal : les invitations reviennent
  await choix.selectOption({ label: "Vases d'honneur Montréal" });
  await barre.getByRole("button", { name: "Changer" }).click();
  await expect(menu.getByRole("link", { name: "Invitations" })).toBeVisible();
});
