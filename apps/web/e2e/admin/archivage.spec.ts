import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V05-10, V05-13 · Le panneau « Archiver ou supprimer » (planche) : archiver une fiche (avec confirmation), la retrouver
// par le filtre « Parti », la restaurer ; une personne qui a un rôle ne s'archive pas.
const BASE = "http://vdh.localhost:3000";

test("archiver, retrouver par « Parti », restaurer", async ({ browser }, info) => {
  test.skip(
    info.project.name !== "desktop",
    "crée et archive une fiche partagée : un seul appareil",
  );
  const nom = `Archive ${Date.now()}`;
  const accueil = await browser.newPage();
  await seConnecterAdmin(accueil, "accueil@test.local");
  await accueil.goto(`${BASE}/admin/fideles/ajouter`, { waitUntil: "domcontentloaded" });
  await accueil.getByLabel("Prénom").fill("Partant");
  await accueil.getByLabel("Nom", { exact: true }).fill(nom);
  await accueil.getByLabel("La personne a entendu et accepté ce consentement.").check();
  await accueil.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  const lien = accueil.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" });
  await expect(lien).toBeVisible();
  const fiche = await lien.getAttribute("href");
  await accueil.close();

  const pasteur = await browser.newPage();
  await seConnecterAdmin(pasteur, "pasteur@test.local");
  await pasteur.goto(`${BASE}${fiche}`, { waitUntil: "domcontentloaded" });
  await pasteur.getByText("Archiver ou supprimer", { exact: true }).click();
  const panneau = pasteur.getByRole("region", {
    name: `Archiver ou supprimer la fiche de Partant ${nom}`,
  });
  await expect(panneau).toContainText("Conservées 5 ans");
  await expect(panneau).toContainText("À la demande de la personne (Loi 25).");
  await pasteur.mouse.move(900, 400);
  await pasteur.screenshot({ path: "tmp/captures/archivage-panneau.png", fullPage: true });
  await panneau.getByLabel("Je confirme l'archivage de cette fiche.").check();
  await panneau.getByRole("button", { name: "Archiver la fiche" }).click();
  await expect(pasteur.getByText(/Fiche archivée le/)).toBeVisible();

  // Elle sort de la liste, et se retrouve avec « Parti »
  await pasteur.goto(`${BASE}/admin/fideles?q=${encodeURIComponent(nom)}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(pasteur.getByRole("link", { name: `Partant ${nom}` })).toHaveCount(0);
  await pasteur.goto(`${BASE}/admin/fideles?statut=left&q=${encodeURIComponent(nom)}`, {
    waitUntil: "domcontentloaded",
  });
  await pasteur.getByRole("link", { name: `Partant ${nom}` }).click();
  await pasteur.getByRole("button", { name: "Restaurer la fiche" }).click();
  await expect(pasteur.getByRole("status")).toHaveText("Fiche restaurée.");
  await expect(pasteur.getByText("Archiver ou supprimer", { exact: true })).toBeVisible();
  await pasteur.close();
});

test("une personne qui a encore un rôle ne s'archive pas", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un seul appareil suffit");
  await seConnecterAdmin(page, "pasteur@test.local");
  // tribu@ (ae000001…04) est responsable de « Tribu 1 »
  await page.goto(`${BASE}/admin/fideles/ae000001-0000-4000-8000-000000000004`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByText("Archiver ou supprimer", { exact: true }).click();
  const panneau = page.getByRole("region", { name: /Archiver ou supprimer la fiche de/ });
  await panneau.getByLabel("Je confirme l'archivage de cette fiche.").check();
  await panneau.getByRole("button", { name: "Archiver la fiche" }).click();
  await expect(panneau.getByRole("alert")).toHaveText(
    "Cette personne a encore un rôle : retirez-le d'abord dans « Rôles ».",
  );
});
