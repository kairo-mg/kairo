import { expect, test } from "../fixtures";
import { ORIGINE_VDH, seConnecterAdmin } from "./aides";

// Lot R4 · « Où suis-je ? » dans l'administration : le fil d'Ariane sur ordinateur et tablette, la flèche vers l'écran
// parent sur téléphone (390 px), rien sur le tableau de bord. Lecture seule (aucune donnée changée) : tous les appareils.
test("fil d'Ariane sur ordinateur, flèche retour au téléphone, rien sur le tableau de bord", async ({
  page,
}) => {
  await seConnecterAdmin(page, "superadmin@test.local");
  const fil = page.getByRole("navigation", { name: "Fil d'Ariane" });
  await expect(fil).toHaveCount(0);

  // Ordinateur ou tablette : tout le chemin, l'écran courant marqué, pas de flèche
  await page.goto(`${ORIGINE_VDH}/admin/cultes/archives`);
  await expect(page.getByRole("heading", { level: 1, name: "Cultes archivés" })).toBeVisible();
  await expect(fil.getByRole("listitem")).toHaveText([
    "Tableau de bord",
    "Cultes",
    "Cultes archivés",
  ]);
  await expect(fil.getByText("Cultes archivés")).toHaveAttribute("aria-current", "page");
  await expect(fil.getByRole("link", { name: /^Revenir/ })).toHaveCount(0);
  await fil.getByRole("link", { name: "Cultes", exact: true }).click();
  await expect(page).toHaveURL(`${ORIGINE_VDH}/admin/cultes`);
  await expect(fil.getByRole("listitem")).toHaveText(["Tableau de bord", "Cultes"]);

  // Téléphone : une seule flèche vers l'écran parent, assez grande pour le doigt
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${ORIGINE_VDH}/admin/cultes/archives`);
  const fleche = fil.getByRole("link", { name: "Revenir à : Cultes" });
  await expect(fleche).toBeVisible();
  expect((await fleche.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await expect(fil.getByRole("listitem")).toHaveCount(0);
  await fleche.click();
  await expect(page).toHaveURL(`${ORIGINE_VDH}/admin/cultes`);
  await expect(fil.getByRole("link", { name: "Revenir à : Tableau de bord" })).toBeVisible();

  // Une fiche (fidele@test.local, seed.sql) : le fil s'arrête à « Fidèles », le nom est le titre de la page
  await page.goto(`${ORIGINE_VDH}/admin/fideles/ae000000-0000-4000-8000-000000000009`);
  await expect(fil.getByRole("link", { name: "Revenir à : Fidèles" })).toBeVisible();
});
