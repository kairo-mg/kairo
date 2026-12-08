import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// Lot 30 · Le tableau de bord (V07-05, V07-07) : un pasteur de Montréal (seed.sql, lot 30, tableau-pasteur@) voit les
// indicateurs de son église (les cultes passés et les présences de Montréal viennent du lot 25 : « Lumière Test » était
// présente au dernier dimanche), la présence par tribu, et filtre par période, tribu et type de culte. Le trésorier
// garde l'accueil de l'administration (le tableau est réservé au pasteur et au super admin).
const BASE = "http://vdh.localhost:3000";

test("pasteur : indicateurs, présence par tribu, filtres", async ({ page }, info) => {
  test.skip(
    info.project.name !== "desktop" && info.project.name !== "tablette",
    "ordinateur et tablette",
  );
  test.skip(info.project.name === "tablette", "un compte : un appareil à la fois");
  await seConnecterAdmin(page, "tableau-pasteur@test.local");
  await page.goto(`${BASE}/admin`);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
  await expect(main.getByText("Dernier culte :", { exact: false })).toContainText(
    "Culte du dimanche (fictif)",
  );

  const indicateurs = main.getByRole("region", { name: "Indicateurs clés" });
  await expect(indicateurs).toContainText("Présents au dernier culte");
  await expect(indicateurs).toContainText("Moyenne des 4 derniers cultes");
  await expect(indicateurs).toContainText("Nouveaux venus sur la période");
  const tribus = main.getByRole("region", { name: "Présence par tribu au dernier culte" });
  await expect(
    tribus.getByRole("listitem").filter({ hasText: "Tribu Nord (fictive)" }),
  ).toContainText("1 / 2");
  // Lot 31 · « À faire cette semaine » (V07-10) et les graphiques (V07-06), chacun avec ses données lisibles
  await expect(main.getByRole("region", { name: "À faire cette semaine" })).toBeVisible();
  const graphique = main.getByRole("region", { name: "Présences par semaine" });
  await expect(
    graphique.getByRole("img", {
      name: /Présence moyenne par culte sur les 12 dernières semaines/,
    }),
  ).toBeVisible();
  // Le tableau des mêmes données, pour les lecteurs d'écran : 12 semaines
  await expect(graphique.locator("table tbody tr")).toHaveCount(12);
  await expect(
    main.getByRole("region", { name: "Nouveaux venus par mois" }).getByRole("img"),
  ).toBeVisible();
  await expect(
    main.getByRole("region", { name: "Dons par mois" }).locator("table tbody tr"),
  ).toHaveCount(12);
  await page.screenshot({ path: `tmp/captures/tableau-${info.project.name}.png`, fullPage: true });
  await graphique.screenshot({ path: `tmp/captures/tableau-presences-${info.project.name}.png` });
  await main
    .getByRole("region", { name: "Nouveaux venus par mois" })
    .screenshot({ path: `tmp/captures/tableau-arrivees-${info.project.name}.png` });

  // Les filtres : le trimestre (lien), puis une tribu (formulaire) ; la période est gardée
  await main.getByRole("link", { name: "Trimestre" }).click();
  await expect(page).toHaveURL(`${BASE}/admin?periode=quarter`);
  await expect(main.getByRole("link", { name: "Trimestre" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await main
    .getByRole("combobox", { name: /^Tribu/ })
    .selectOption({ label: "Tribu Nord (fictive)" });
  await main.getByRole("button", { name: "Appliquer" }).click();
  await expect(page).toHaveURL(/periode=quarter&tribu=d1000011-/);
  await expect(indicateurs).toContainText("Présents au dernier culte");
  // Un filtre trafiqué revient au défaut, sans erreur
  await page.goto(`${BASE}/admin?periode=semaine&tribu=pas-un-id`);
  await expect(main.getByRole("link", { name: "Mois" })).toHaveAttribute("aria-current", "page");
});

test("le trésorier garde l'accueil de l'administration", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil");
  await seConnecterAdmin(page, "dons-tresorier@test.local");
  await page.goto(`${BASE}/admin`);
  await expect(
    page.getByRole("main").getByRole("region", { name: "Indicateurs clés" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("main").getByText("Bonjour, Trésorière", { exact: false }),
  ).toBeVisible();
});
