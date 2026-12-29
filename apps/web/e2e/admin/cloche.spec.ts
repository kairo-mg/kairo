import { expect, test } from "../fixtures";
import { pageSansReact, seConnecterAdmin } from "./aides";

// Lot G1 · La cloche de l'administration, à Montréal (fiches-pasteur@, pasteur principal ; seed.sql : une proposition de
// rôle en attente). La cloche ouvre un panneau sans quitter la page ; Échap le ferme ; « Tout voir » mène à la page des
// notifications, filtrable ; « Tout marquer comme lu » ; un élément mène à l'écran où il se décide.
const BASE = "http://vdh.localhost:3000";

test("cloche : panneau, Échap, page des notifications, tout lu, ouvrir un élément", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  await seConnecterAdmin(page, "fiches-pasteur@test.local");
  const cloche = page.getByRole("button", { name: /^Notifications/ });
  await expect(cloche).toHaveAttribute("aria-expanded", "false");

  await cloche.click();
  const panneau = page.getByRole("region", { name: "Notifications", exact: true });
  await expect(panneau).toBeVisible();
  await expect(panneau.getByText("Proposition : Accueil Test, trésorier")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panneau).toHaveCount(0);
  await expect(cloche).toBeFocused();

  await cloche.click();
  await panneau.getByRole("link", { name: "Tout voir" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/notifications`);
  await page.getByRole("link", { name: "Propositions de rôle" }).click();
  await expect(page).toHaveURL(`${BASE}/admin/notifications?type=role`);
  const liste = page.getByRole("region", { name: "Notifications", exact: true });
  await expect(
    liste.getByRole("link", { name: "Proposition : Accueil Test, trésorier" }),
  ).toBeVisible();
  const toutLu = page.getByRole("button", { name: "Tout marquer comme lu" });
  if (await toutLu.isVisible()) await toutLu.click();
  await expect(toutLu).toHaveCount(0);
  await expect(liste.getByText("Non lue")).toHaveCount(0);

  await cloche.click();
  await panneau.getByRole("button", { name: /Proposition : Accueil Test, trésorier/ }).click();
  await expect(page).toHaveURL(`${BASE}/admin/roles`);
});

// Réseau lent : l'appui fait avant l'arrivée du JavaScript ouvre le panneau dès que la page est prête
test("cloche : un appui avant la fin du chargement ouvre le panneau", async ({
  browser,
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un parcours d'administration suffit");
  await seConnecterAdmin(page, "fiches-pasteur@test.local");
  const { contexte, lente, liberer } = await pageSansReact(browser, page);
  await lente.goto(`${BASE}/admin/compte`, { waitUntil: "commit" });
  const cloche = lente.getByRole("button", { name: /^Notifications/ });
  await cloche.click();
  liberer();
  await expect(lente.getByRole("region", { name: "Notifications", exact: true })).toBeVisible();
  await expect(cloche).toHaveAttribute("aria-expanded", "true");
  await contexte.close();
});
