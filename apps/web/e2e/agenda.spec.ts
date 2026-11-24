import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";

// V06-13, V06-14, V06-15 · Le prochain programme sur l'accueil (compte à rebours, « Ajouter au calendrier », partage),
// puis l'agenda : la semaine, les groupes, les filtres, le mois, un jour choisi. Compte et programmes fictifs à part
// (seed.sql, lot 23) : agenda-fidele@ et trois programmes de toute l'église de Montréal, dans 2, 4 et 40 jours.
const BASE = "http://vdh.localhost:3000";

test("prochain programme, fichier .ics, partage, puis l'agenda et ses filtres", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil");
  test.slow();
  await connecterFidele(page, "agenda-fidele@test.local");

  const prochain = page.getByRole("region", { name: "Prochain programme" });
  await expect(prochain).toContainText("Culte de célébration (fictif)");
  await expect(prochain).toContainText("Dans 2 jours");
  await expect(prochain).toContainText("Salle principale (fictive) · toute l'église");

  await page.screenshot({
    path: `tmp/captures/accueil-programme-${info.project.name}.png`,
    fullPage: true,
  });

  // « Ajouter au calendrier » : un vrai fichier iCalendar
  const lien = prochain.getByRole("link", { name: "Ajouter au calendrier" });
  // Lu par le navigateur (sa session) : la même requête que le téléphone
  const href = (await lien.getAttribute("href"))!;
  const fichier = await page.evaluate(async (adresse) => {
    const r = await fetch(adresse);
    return { statut: r.status, type: r.headers.get("content-type"), corps: await r.text() };
  }, href);
  expect(fichier.statut).toBe(200);
  expect(fichier.type).toBe("text/calendar; charset=utf-8");
  expect(fichier.corps).toContain("SUMMARY:Culte de célébration (fictif)");

  // V06-13 · Sans menu de partage (ordinateur) : le texte est copié
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await prochain.getByRole("button", { name: /^Partager/ }).click();
  await expect(prochain.getByRole("status")).toHaveText(
    "Copié : vous pouvez le coller dans un message.",
  );
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^Culte de célébration \(fictif\) · .+ · Salle principale \(fictive\)$/,
  );

  // L'agenda, par son onglet
  const barre = page.getByRole("navigation", { name: "Navigation de l'application" });
  await barre.getByRole("link", { name: "Agenda" }).click();
  await expect(page).toHaveURL(`${BASE}/agenda`);
  await expect(barre.getByRole("link", { name: "Agenda" })).toHaveAttribute("aria-current", "page");
  const semaine = page.getByRole("region", { name: "Cette semaine" });
  await expect(semaine).toContainText("Culte de célébration (fictif)");
  await expect(semaine).toContainText("Soirée de prière (fictif)");
  await expect(page.getByText("Culte de fin de mois (fictif)")).toBeVisible();
  await page.screenshot({ path: `tmp/captures/agenda-${info.project.name}.png`, fullPage: true });

  // Les filtres
  const filtres = page.getByRole("navigation", { name: "Filtrer les programmes" });
  await filtres.getByRole("link", { name: "Ma tribu" }).click();
  await expect(page.getByText("Aucun programme pour ce filtre.")).toBeVisible();
  await filtres.getByRole("link", { name: "Cultes" }).click();
  await expect(page.getByRole("region", { name: "Cette semaine" })).toContainText(
    "Soirée de prière (fictif)",
  );

  // Un jour choisi dans la semaine : ses programmes seulement
  await page
    .getByRole("navigation", { name: "Les sept prochains jours" })
    .getByRole("link", { name: /programme prévu/ })
    .first()
    .click();
  await expect(page.getByText("Culte de célébration (fictif)")).toBeVisible();
  await expect(page.getByText("Soirée de prière (fictif)")).toHaveCount(0);
  await page.getByRole("link", { name: "Tout afficher" }).click();

  // Le mois
  await page.getByRole("link", { name: "Voir tout le mois" }).click();
  await expect(page).toHaveURL(/vue=mois/);
  await expect(page.getByRole("region", { name: /^Calendrier de / })).toBeVisible();
  await page.screenshot({
    path: `tmp/captures/agenda-mois-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "Réduire à la semaine" }).click();
  await expect(page.getByRole("navigation", { name: "Les sept prochains jours" })).toBeVisible();
});
