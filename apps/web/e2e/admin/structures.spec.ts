import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V03-10, V03-14 · Tribus et départements ; paramètres de l'église.
// Les parcours qui CHANGENT des données partagées ne tournent que sur l'ordinateur, et remettent tout en place.

test("tribus et départements : créer, renommer, archiver ; une tribu qui a un responsable ne s'archive pas", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "change des groupes partagés : un seul appareil");
  await seConnecterAdmin(page, "superadmin@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Tribus et départements" })
    .click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/structures");
  const tribus = page.getByRole("region", { name: "Tribus" });
  await expect(tribus.getByText("Resp. : Tribu Test · 2 membres")).toBeVisible();
  // La souris quitte le menu (il s'ouvre au survol) avant la capture
  await page.mouse.move(900, 500);
  await expect(page).toHaveScreenshot("admin-structures.png");

  // Créer, renommer, archiver une tribu propre à ce passage
  const nom = `Tribu essai ${Date.now()}`;
  const nouvelle = tribus.getByRole("heading", { name: "Nouvelle tribu" }).locator("..");
  await nouvelle.getByLabel("Nom", { exact: true }).fill(nom);
  await nouvelle.getByRole("button", { name: "Ajouter" }).click();
  await expect(tribus.getByText(nom, { exact: true })).toBeVisible();

  // La ligne du groupe : son nom exact
  const ligne = (texte: string) =>
    tribus.getByRole("listitem").filter({ has: page.getByText(texte, { exact: true }) });
  await ligne(nom).getByText("Renommer", { exact: true }).click();
  const renomme = `${nom} bis`;
  await ligne(nom).getByLabel("Nom", { exact: true }).fill(renomme);
  await ligne(nom).getByRole("button", { name: "Enregistrer" }).click();
  await expect(tribus.getByText(renomme, { exact: true })).toBeVisible();

  await ligne(renomme).getByText("Archiver", { exact: true }).click();
  await tribus.getByRole("button", { name: `Confirmer l'archivage de ${renomme}` }).click();
  await expect(tribus.getByText(renomme, { exact: true })).toHaveCount(0);

  // « Tribu 1 » a un responsable : la base refuse de l'archiver, avec un message clair
  await ligne("Tribu 1").getByText("Archiver", { exact: true }).click();
  await tribus.getByRole("button", { name: "Confirmer l'archivage de Tribu 1" }).click();
  await expect(ligne("Tribu 1").getByRole("alert")).toHaveText(
    "Ce groupe a encore un responsable : retirez-le d'abord, dans « Rôles ».",
  );
});

test("paramètres : le super admin règle le seuil ; la durée de conservation est au pasteur principal", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "change des réglages partagés : un seul appareil");
  // Deux connexions complètes à la suite (super admin, puis pasteur principal)
  test.slow();
  const superAdmin = await browser.newPage();
  await seConnecterAdmin(superAdmin, "superadmin@test.local");
  await superAdmin.goto("http://vdh.localhost:3000/admin/parametres");
  await expect(
    superAdmin.getByLabel("Durée de conservation après l'archivage d'une fiche"),
  ).toBeDisabled();
  await expect(superAdmin).toHaveScreenshot("admin-parametres.png");
  await superAdmin.getByLabel("Alerter le responsable de tribu après").selectOption("3");
  await superAdmin.getByRole("button", { name: "Enregistrer les paramètres" }).click();
  await expect(superAdmin.getByRole("status")).toHaveText("Paramètres enregistrés.");
  await superAdmin.reload();
  await expect(superAdmin.getByLabel("Alerter le responsable de tribu après")).toHaveValue("3");
  await superAdmin.close();

  // Le pasteur principal change la durée, puis remet tout comme avant
  const pasteur = await browser.newPage();
  await seConnecterAdmin(pasteur, "pasteur@test.local");
  await pasteur.goto("http://vdh.localhost:3000/admin/parametres");
  const duree = pasteur.getByLabel("Durée de conservation après l'archivage d'une fiche");
  await expect(duree).toBeEnabled();
  await duree.selectOption("7");
  await pasteur.getByRole("button", { name: "Enregistrer les paramètres" }).click();
  await expect(pasteur.getByRole("status")).toHaveText("Paramètres enregistrés.");
  await pasteur.reload();
  await expect(duree).toHaveValue("7");
  await duree.selectOption("5");
  await pasteur.getByLabel("Alerter le responsable de tribu après").selectOption("2");
  await pasteur.getByRole("button", { name: "Enregistrer les paramètres" }).click();
  await expect(pasteur.getByRole("status")).toHaveText("Paramètres enregistrés.");
  await pasteur.close();
});

test("le média : ni « Tribus et départements » ni « Paramètres » dans le menu, et rien à modifier", async ({
  page,
}) => {
  // media@ plutôt que accueil@ : moins de connexions simultanées sur le même compte de test
  await seConnecterAdmin(page, "media@test.local");
  const menu = page.getByRole("navigation", { name: "Administration" });
  await expect(menu.getByRole("link", { name: "Tribus et départements" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Paramètres de l'église" })).toHaveCount(0);
  for (const chemin of ["/admin/structures", "/admin/parametres"]) {
    await page.goto(`http://vdh.localhost:3000${chemin}`);
    await expect(page.getByRole("button", { name: /Ajouter|Enregistrer/ })).toHaveCount(0);
  }
});
