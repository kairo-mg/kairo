import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V06-06, V06-07 · « Messages et annonces » : le compteur de destinataires suit les filtres AVANT l'envoi, le bouton dit
// à combien de personnes le message part, et le message apparaît dans « Messages envoyés ». Un responsable de tribu
// n'écrit qu'à sa tribu ; l'accueil n'a pas l'écran.
// Public choisi pour ne gêner aucun autre test : « Tribu 2 » (une seule personne, media@, sans sexe ni date de
// naissance connus : un filtre de sexe la retire).
const BASE = "http://vdh.localhost:3000";

test("pasteur : compteur, filtres, envoi, puis « Messages envoyés »", async ({ page }, info) => {
  // Une connexion complète (double authentification), puis plusieurs allers-retours avec la base
  test.slow();
  await seConnecterAdmin(page, "adjoint@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Messages et annonces" })
    .click();
  await expect(page).toHaveURL(`${BASE}/admin/messages`);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Messages et annonces" })).toBeVisible();

  const compteur = main.getByTestId("compteur");
  await expect(compteur).toContainText(/personnes? recevr/);
  await main.getByLabel("Groupe").selectOption({ label: "Tribu 2" });
  await expect(compteur).toHaveText("1 personne recevra ce message");
  await expect(main.getByRole("button", { name: "Envoyer à 1 personne" })).toBeEnabled();

  await main.getByLabel("Sexe").selectOption({ label: "Femmes" });
  await expect(compteur).toHaveText("Personne ne recevra ce message");
  await expect(main.getByRole("button", { name: "Envoyer" })).toBeDisabled();
  await main.getByLabel("Sexe").selectOption({ label: "Tous" });
  await expect(compteur).toHaveText("1 personne recevra ce message");

  await page.mouse.move(900, 400);
  await page.screenshot({ path: `tmp/captures/messages-${info.project.name}.png` });

  const titre = `Répétition (fictif) ${info.project.name} ${Date.now()}`;
  await main.getByLabel("Titre", { exact: true }).fill(titre);
  await main.getByLabel("Message", { exact: true }).fill("Message de test, fictif.");
  await main.getByRole("button", { name: "Envoyer à 1 personne" }).click();
  await expect(bandeau(page).getByText("Message envoyé à 1 personne.")).toBeVisible();
  const envoyes = main.getByRole("region", { name: "Messages envoyés" });
  await expect(envoyes.getByText(titre)).toBeVisible();
  await expect(envoyes.getByText("Tribu 2").first()).toBeVisible();
});

test("responsable de tribu : seulement sa tribu ; l'accueil n'a pas l'écran", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "deux connexions de plus : un seul appareil suffit");
  test.slow();
  await seConnecterAdmin(page, "tribu@test.local");
  await page.goto(`${BASE}/admin/messages`, { waitUntil: "domcontentloaded" });
  const groupe = page.getByRole("main").getByLabel("Groupe");
  await expect(groupe.locator("option")).toHaveText(["Tribu 1"]);
  await expect(page.getByRole("main").getByTestId("compteur")).toHaveText(
    "2 personnes recevront ce message",
  );

  const accueil = await browser.newPage();
  await seConnecterAdmin(accueil, "accueil@test.local");
  expect(
    (await accueil.goto(`${BASE}/admin/messages`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
  await accueil.close();
});
