import { connecterFidele } from "./connexion-fidele";
import { seConnecterAdmin } from "./admin/aides";
import { expect, test } from "./fixtures";

// V08-02 · « Donner mon avis » : un fidèle (avis-fidele@, Saint-Hyacinthe) écrit depuis Réglages › Aide ; le super
// admin de l'église le lit dans « Donner mon avis » de l'administration, avec l'écran d'origine, et le trie.
const BASE = "http://vdh.localhost:3000";

test("un fidèle envoie un avis, le super admin le trie", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un appareil à la fois");
  const message = `Le bouton de l'agenda est petit (retour fictif ${Date.now()}).`;
  await connecterFidele(page, "avis-fidele@test.local");
  await page.goto(`${BASE}/moi/reglages`);
  await page.getByRole("link", { name: /Donner mon avis/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Donner mon avis" })).toBeVisible();
  await page.getByLabel("Votre message").fill(message);
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("Merci ! Votre message a été envoyé.")).toBeVisible();

  await page.context().clearCookies();
  await seConnecterAdmin(page, "superadmin@test.local");
  await page.getByRole("link", { name: "Donner mon avis" }).click();
  const retour = page.getByRole("listitem").filter({ hasText: message });
  await expect(retour).toContainText("Nouveau");
  await expect(retour).toContainText("De Avis Test");
  await expect(retour).toContainText("Écran : /moi/reglages");
  await retour.getByLabel("Niveau").selectOption("important");
  await retour.getByRole("button", { name: "Enregistrer le tri du retour de Avis Test" }).click();
  // Le retour passe à « Trié · Important » et le formulaire garde le niveau enregistré
  const trie = page.getByRole("listitem").filter({ hasText: message });
  await expect(trie).toContainText("Trié");
  await expect(trie).toContainText("Important");
  await expect(trie.getByLabel("Niveau")).toHaveValue("important");
  await trie.getByLabel("Traité").check();
  await trie.getByRole("button", { name: "Enregistrer le tri du retour de Avis Test" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: message })).toContainText("Fait");
  await expect(
    page.getByRole("listitem").filter({ hasText: message }).getByLabel("Traité"),
  ).toBeChecked();
  await page.screenshot({ path: `tmp/captures/avis-${info.project.name}.png`, fullPage: true });
});

test("un responsable envoie un avis mais ne voit pas ceux des autres", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un appareil à la fois");
  await seConnecterAdmin(page, "accueil@test.local");
  await page.getByRole("link", { name: "Donner mon avis" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Retours reçus" })).toHaveCount(0);
  await page.getByLabel("Votre message").fill("Retour fictif de l'accueil.");
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByText("Merci ! Votre retour a été envoyé.")).toBeVisible();
});
