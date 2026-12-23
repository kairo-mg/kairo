import { seConnecterAdmin } from "./admin/aides";
import { connecterFidele } from "./connexion-fidele";
import { bandeau, expect, test } from "./fixtures";

// V06-09 · « Envoi d'un message ciblé et réception côté fidèle » (fiche 0.6.0) : le pasteur écrit à « Tribu 3 » et
// l'affiche sur l'accueil ; le fidèle de cette tribu (annonces-fidele@, seed.sql lot 22) le voit dans « Annonces »,
// l'ouvre en entier, et il n'est plus « nouveau » ensuite.
// Informations à jour pour tous les fidèles : le fidèle a DÉJÀ l'application ouverte quand le message part ; il le voit
// arriver sans recharger ni tirer vers le bas (actualiser.tsx demande l'empreinte toutes les 20 secondes).
const BASE = "http://vdh.localhost:3000";

test("un message ciblé, affiché sur l'accueil du fidèle, ouvert en entier", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte fidèle : un seul appareil");
  test.slow();
  const titre = `Rencontre de la tribu (fictif) ${Date.now()}`;
  const fidele = await browser.newPage();
  await connecterFidele(fidele, "annonces-fidele@test.local");
  await seConnecterAdmin(page, "adjoint@test.local");
  await page.goto(`${BASE}/admin/messages`, { waitUntil: "domcontentloaded" });
  const main = page.getByRole("main");
  await main.getByLabel("Groupe").selectOption({ label: "Tribu 3" });
  await expect(main.getByTestId("compteur")).toHaveText("1 personne recevra ce message");
  await main.getByLabel("Titre", { exact: true }).fill(titre);
  await main
    .getByLabel("Message", { exact: true })
    .fill("Nous nous retrouvons samedi.\n\nApportez un dessert. Message de test, fictif.");
  await main.getByLabel("Afficher aussi sur l'accueil").check();
  await main.getByRole("button", { name: "Envoyer à 1 personne" }).click();
  await expect(bandeau(page).getByText("Message envoyé à 1 personne.")).toBeVisible();

  // Sans geste du fidèle : l'annonce arrive d'elle-même (une vérification toutes les 20 s, d'où 45 s au plus)
  const annonces = fidele.getByRole("region", { name: "Annonces" });
  const lien = annonces.getByRole("link", { name: titre });
  await expect(lien).toBeVisible({ timeout: 45_000 });
  await expect(annonces.getByText(/pour vous$/)).toBeVisible();
  await expect(lien).toContainText("Tribu 3");
  await fidele.screenshot({
    path: `tmp/captures/annonces-accueil-${info.project.name}.png`,
    fullPage: true,
  });
  await lien.click();
  await expect(fidele.getByRole("heading", { level: 1, name: titre })).toBeVisible();
  await expect(fidele.getByText("Apportez un dessert. Message de test, fictif.")).toBeVisible();

  // Ouvert : il n'est plus « Nouveau » dans la liste (la lecture est enregistrée par le navigateur)
  await expect
    .poll(
      async () => {
        await fidele.goto(`${BASE}/messages`);
        return fidele.getByRole("link", { name: titre }).textContent();
      },
      { timeout: 10_000 },
    )
    .not.toContain("Nouveau");
  await fidele.close();
});
