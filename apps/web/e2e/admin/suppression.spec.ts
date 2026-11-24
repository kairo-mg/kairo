import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V05-11 · Supprimer une fiche (Loi 25) : le pasteur principal garde une note ; le super admin supprime la fiche après
// la demande écrite et son nom complet ; la fiche devient anonyme et ne se restaure pas.
const BASE = "http://vdh.localhost:3000";

test("garder une note, puis supprimer la fiche à la demande de la personne", async ({
  browser,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "crée et supprime une fiche partagée : un seul appareil",
  );
  test.slow();
  const nom = `Loi25 ${Date.now()}`;
  const accueil = await browser.newPage();
  await seConnecterAdmin(accueil, "accueil@test.local");
  await accueil.goto(`${BASE}/admin/fideles/ajouter`, { waitUntil: "domcontentloaded" });
  await accueil.getByLabel("Prénom").fill("Demandeuse");
  await accueil.getByLabel("Nom", { exact: true }).fill(nom);
  await accueil.getByLabel("La personne a entendu et accepté ce consentement.").check();
  await accueil.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  const lien = accueil.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" });
  await expect(lien).toBeVisible();
  const fiche = `${BASE}${await lien.getAttribute("href")}`;
  await accueil.close();

  // Le pasteur principal écrit une note, puis la garde (conservation légale)
  const pasteur = await browser.newPage();
  await seConnecterAdmin(pasteur, "pasteur@test.local");
  await pasteur.goto(fiche, { waitUntil: "domcontentloaded" });
  const notes = pasteur.getByRole("region", { name: "Notes pastorales confidentielles" });
  await notes.getByLabel("Nouvelle note confidentielle").fill("Note fictive à garder.");
  await notes.getByRole("button", { name: "Enregistrer la note" }).click();
  await expect(notes.getByRole("status")).toHaveText("La note a été enregistrée.");
  await notes.getByRole("button", { name: "Consulter les notes" }).click();
  await notes.getByRole("button", { name: "Garder (conservation légale)" }).click();
  await expect(notes.getByText("Gardée par le pasteur principal")).toBeVisible();
  // Le pasteur ne supprime pas : seul le super admin
  await pasteur.getByText("Archiver ou supprimer", { exact: true }).click();
  await expect(
    pasteur.getByText("Seul le super admin supprime une fiche, sur demande écrite de la personne."),
  ).toBeVisible();
  await pasteur.close();

  const admin = await browser.newPage();
  await seConnecterAdmin(admin, "superadmin@test.local");
  await admin.goto(fiche, { waitUntil: "domcontentloaded" });
  await admin.getByText("Archiver ou supprimer", { exact: true }).click();
  const panneau = admin.getByRole("region", {
    name: `Archiver ou supprimer la fiche de Demandeuse ${nom}`,
  });
  await panneau.getByLabel("J'ai reçu la demande écrite de la personne.").check();
  await panneau.getByLabel(/Pour confirmer, saisissez son nom complet/).fill("Demandeuse");
  await panneau.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(panneau.getByRole("alert")).toHaveText(
    "Le nom saisi ne correspond pas. Saisissez exactement son prénom et son nom.",
  );
  // Après un refus, le formulaire se vide : il faut tout confirmer de nouveau (voulu, pour une suppression)
  await panneau.getByLabel("J'ai reçu la demande écrite de la personne.").check();
  await panneau
    .getByLabel(/Pour confirmer, saisissez son nom complet/)
    .fill(`demandeuse ${nom.toUpperCase()}`);
  await panneau.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(
    admin.getByText(/Fiche supprimée le .* à la demande de la personne \(Loi 25\)/),
  ).toBeVisible();
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText("Personne anonyme");
  await expect(admin.getByRole("button", { name: "Restaurer la fiche" })).toHaveCount(0);
  await admin.close();
});
