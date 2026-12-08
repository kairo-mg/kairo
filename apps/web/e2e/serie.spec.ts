import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// Lot 25 · La carte de membre (V06-20) et la série de présences (V06-21).
// Compte fictif à part (seed.sql, lot 25) : serie-fidele@ (« Lumière Test », Montréal, Tribu Nord, assemblée, arrivée
// il y a 8 mois). Présente aux 8 derniers dimanches sauf le 4e : série 3 (lampe éteinte : rien cette semaine), record 4.
const BASE = "http://vdh.localhost:3000";

test("la lampe, « Ma série », la pause pour un voyage, la carte de membre", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil (ordinateur)");
  await connecterFidele(page, "serie-fidele@test.local");

  // L'accueil : la lampe à gauche de la cloche, 3 semaines, éteinte
  await page.goto(`${BASE}/`);
  const lampe = page.getByRole("link", { name: /Ma série : 3 semaines de suite/ });
  await expect(lampe).toBeVisible();
  await expect(lampe).toContainText("3");
  await lampe.click();
  await expect(page).toHaveURL(`${BASE}/serie`);

  // « Ma série »
  await expect(page.getByRole("heading", { name: "Ma série", level: 1 })).toBeVisible();
  const actuelle = page.getByRole("region", { name: "Série actuelle" });
  await expect(actuelle).toContainText("3");
  await expect(actuelle).toContainText("semaines de suite");
  await expect(actuelle).toContainText("Pointez votre présence cette semaine pour passer à 4.");
  await expect(actuelle).toContainText("Record : 4 semaines");
  await expect(actuelle.getByRole("link", { name: "Pointer ma présence" })).toHaveAttribute(
    "href",
    "/presence",
  );
  const semaines = page.getByRole("region", { name: "12 dernières semaines" });
  await expect(semaines.getByRole("listitem")).toHaveCount(12);
  await expect(semaines).toContainText("7 sur 12");
  await expect(semaines.getByRole("listitem").last()).toContainText("semaine en cours");
  await expect(page.getByText("Il n'y a aucun classement.", { exact: false })).toBeVisible();
  await page.screenshot({ path: `tmp/captures/serie-${info.project.name}.png`, fullPage: true });

  // La pause pour un voyage (rejouable : on reprend à la fin)
  const pause = page.getByRole("region", { name: /Vous partez en voyage|Série en pause/ });
  if (await pause.getByRole("button", { name: "Reprendre" }).isVisible()) {
    await pause.getByRole("button", { name: "Reprendre" }).click();
    await expect(page.getByRole("button", { name: "Mettre en pause" })).toBeVisible();
  }
  const champ = page.getByLabel("Date de retour");
  const max = await champ.getAttribute("max");
  await champ.fill(max!);
  await page.getByRole("button", { name: "Mettre en pause" }).click();
  await expect(page.getByRole("heading", { name: "Série en pause" })).toBeVisible();
  await expect(page.getByText("Votre série vous attend.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect(page.getByRole("heading", { name: "Vous partez en voyage ?" })).toBeVisible();

  // La carte de membre, en haut de « Moi »
  await page.goto(`${BASE}/moi`);
  const carte = page.getByRole("region", { name: "Ma carte de membre" });
  await expect(carte).toContainText("LT");
  await expect(carte).toContainText("Lumière Test");
  await expect(carte).toContainText("Assemblée · Tribu Nord (fictive) · depuis");
  await expect(carte).toContainText("Vases d'honneur Montréal");
  await page.screenshot({ path: `tmp/captures/moi-${info.project.name}.png`, fullPage: true });
});
