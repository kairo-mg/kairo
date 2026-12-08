import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// Lot H2 · Les corrections de l'administration, à Montréal (fiches-pasteur@, pasteur principal, seed.sql) : rien de ce
// que les autres parcours lisent à Saint-Hyacinthe ne change. Une tribu créée par le test, avec une fiche fictive sans
// compte, sert de public à une annonce (personne n'est dérangé), puis est archivée et restaurée ; un type de culte aussi.
const BASE = "http://vdh.localhost:3000";

test("annonce corrigée puis retirée ; tribu et type de culte archivés puis restaurés", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  test.slow();
  const suffixe = `${Date.now()}`;
  const tribu = `Tribu H2 ${suffixe}`;
  await seConnecterAdmin(page, "fiches-pasteur@test.local");

  // Une tribu propre à ce passage
  await page.goto(`${BASE}/admin/structures`, { waitUntil: "domcontentloaded" });
  const tribus = page.getByRole("region", { name: "Tribus" });
  const nouvelle = tribus.getByRole("heading", { name: "Nouvelle tribu" }).locator("..");
  await nouvelle.getByLabel("Nom", { exact: true }).fill(tribu);
  await nouvelle.getByRole("button", { name: "Ajouter" }).click();
  await expect(tribus.getByText(tribu, { exact: true })).toBeVisible();

  // Une fiche fictive SANS compte dans cette tribu : l'annonce a un destinataire, que personne ne lit
  await page.goto(`${BASE}/admin/fideles/ajouter`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Prénom").fill("Destinataire");
  await page.getByLabel("Nom", { exact: true }).fill(`H2 ${suffixe}`);
  await page.getByLabel("La personne a entendu et accepté ce consentement.").check();
  await page.getByRole("button", { name: "Créer la fiche", exact: true }).click();
  await page.getByRole("link", { name: "Ouvrir la fiche et préparer sa carte" }).click();
  await page.getByRole("combobox", { name: "Tribu", exact: true }).selectOption({ label: tribu });
  await page.getByRole("button", { name: "Assigner la tribu", exact: true }).click();
  await expect(page.getByText("Tribu enregistrée.")).toBeVisible();

  // Une annonce à cette tribu : corrigée, puis retirée
  await page.goto(`${BASE}/admin/messages`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Titre", { exact: true }).fill(`Annonce H2 ${suffixe}`);
  await page.getByLabel("Message", { exact: true }).fill("Texte fictif.");
  await page.getByRole("combobox", { name: "Groupe", exact: true }).selectOption({ label: tribu });
  await page.getByRole("button", { name: /^Envoyer/ }).click();
  await expect(page.getByText(/Message envoyé/)).toBeVisible();
  const envoyes = page.getByRole("region", { name: "Messages envoyés" });
  const ligne = envoyes.getByRole("listitem").filter({ hasText: `Annonce H2 ${suffixe}` });
  await expect(ligne).toBeVisible();

  await ligne.getByLabel(`Corriger « Annonce H2 ${suffixe} »`).click();
  await ligne.getByLabel("Titre corrigé", { exact: true }).fill(`Annonce H2 corrigée ${suffixe}`);
  await ligne.getByRole("button", { name: "Enregistrer la correction" }).click();
  const corrigee = envoyes
    .getByRole("listitem")
    .filter({ hasText: `Annonce H2 corrigée ${suffixe}` });
  await expect(corrigee.getByText("Corrigée", { exact: true })).toBeVisible();

  await corrigee.getByLabel(`Retirer « Annonce H2 corrigée ${suffixe} »`).click();
  await corrigee.getByLabel("Je confirme : retirer cette annonce.").check();
  await corrigee.getByRole("button", { name: "Retirer l'annonce" }).click();
  await expect(envoyes.getByText(`Annonce H2 corrigée ${suffixe}`)).toHaveCount(0);

  // La tribu archivée se restaure depuis « Groupes archivés »
  await page.goto(`${BASE}/admin/structures`, { waitUntil: "domcontentloaded" });
  const ligneTribu = tribus
    .getByRole("listitem")
    .filter({ has: page.getByText(tribu, { exact: true }) });
  await ligneTribu.getByText("Archiver", { exact: true }).click();
  await tribus.getByRole("button", { name: `Confirmer l'archivage de ${tribu}` }).click();
  await expect(tribus.getByText(tribu, { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Voir les groupes archivés" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/structures/archives`);
  await page.getByRole("button", { name: `Restaurer ${tribu}` }).click();
  await expect(page.getByText("Groupe restauré.")).toBeVisible();
  // Lot R4 · Le fil d'Ariane remplace le lien « Retour » de la page (ordinateur : « Tribus et départements » ;
  // téléphone : la flèche « Revenir à : Tribus et départements »)
  await page
    .getByRole("navigation", { name: "Fil d'Ariane" })
    .getByRole("link", { name: "Tribus et départements" })
    .click();
  await expect(tribus.getByText(tribu, { exact: true })).toBeVisible();

  // Un type de culte archivé se restaure depuis « Cultes archivés »
  const type = `Type H2 ${suffixe}`;
  await page.goto(`${BASE}/admin/cultes`, { waitUntil: "domcontentloaded" });
  const types = page.getByRole("heading", { name: "Types de cultes", exact: true }).locator("..");
  await types
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Ajouter le type", exact: true }) })
    .getByLabel("Nom du type")
    .fill(type);
  await types.getByRole("button", { name: "Ajouter le type", exact: true }).click();
  const ligneType = types
    .getByRole("listitem")
    .filter({ has: page.locator(`input[value="${type}"]`) });
  await expect(ligneType).toBeVisible();
  await ligneType.getByText("Archiver", { exact: true }).click();
  await ligneType.getByRole("button", { name: "Confirmer l’archivage" }).click();
  await expect(types.locator(`input[value="${type}"]`)).toHaveCount(0);
  await page.getByRole("link", { name: "Voir les cultes archivés" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/cultes/archives`);
  await page.getByRole("button", { name: `Restaurer ${type}` }).click();
  await expect(page.getByText("Restauré.")).toBeVisible();
  await page.goto(`${BASE}/admin/cultes`, { waitUntil: "domcontentloaded" });
  await expect(types.locator(`input[value="${type}"]`)).toHaveCount(1);
});
