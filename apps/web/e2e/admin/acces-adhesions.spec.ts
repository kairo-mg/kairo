import type { Page } from "@playwright/test";
import { bandeau, expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// V03-11, V03-13 · Le fidèle demande à rejoindre un département ; son responsable accepte ; le fidèle le quitte.
// Le super admin active puis désactive un module. Les parcours qui CHANGENT des données partagées ne tournent que sur
// l'ordinateur, et remettent tout en place.
const MAILPIT = "http://127.0.0.1:54324/api/v1";
type Message = { ID: string; Created: string; To: { Address: string }[] };

// Connexion d'un fidèle par code (V02-07) : le code est lu dans Mailpit, parmi les courriels reçus depuis la demande
async function connecterFidele(page: Page, adresse: string) {
  await page.goto("http://vdh.localhost:3000/connexion");
  const depuis = Date.now() - 1000;
  await page.getByLabel("Courriel").fill(adresse);
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await expect(page.getByRole("heading", { name: "Saisissez votre code" })).toBeVisible();
  let code: string | undefined;
  for (let essai = 0; essai < 30 && code === undefined; essai++) {
    const liste = (await (await fetch(`${MAILPIT}/messages`)).json()) as { messages: Message[] };
    for (const m of liste.messages.filter(
      (m) => m.To.some((d) => d.Address === adresse) && Date.parse(m.Created) >= depuis,
    )) {
      const { Text } = (await (await fetch(`${MAILPIT}/message/${m.ID}`)).json()) as {
        Text: string;
      };
      code ??= /\b(\d{6})\b/.exec(Text)?.[1];
    }
    if (code === undefined) await new Promise((r) => setTimeout(r, 500));
  }
  expect(code, "le code de connexion arrive dans Mailpit").toBeDefined();
  await page.getByLabel("Code de connexion").fill(code!);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/");
}

test("adhésion : le fidèle demande « Chantres », le responsable accepte, le fidèle quitte", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "change des adhésions partagées : un seul appareil");
  test.slow();
  const fidele = await browser.newPage();
  await connecterFidele(fidele, "fidele@test.local");
  // V06-01 : les départements sont dans « Mon église »
  await fidele.goto("http://vdh.localhost:3000/eglise", { waitUntil: "domcontentloaded" });
  // Lot D2b · La carte « Ma tribu » : le responsable en « Prénom N. » et un nombre, jamais une liste
  const tribu = fidele.getByRole("region", { name: "Ma tribu" });
  await expect(tribu).toContainText("Tribu 1");
  await expect(tribu).toContainText("Responsable : Tribu T. · 2 membres");
  const chantres = fidele
    .getByRole("region", { name: "Départements" })
    .getByRole("listitem")
    .filter({ hasText: "Chantres (fictif)" });
  // Le responsable et le nombre de membres, chacun sur sa ligne
  await expect(chantres.getByText("Resp. : Département T.", { exact: true })).toBeVisible();
  await expect(chantres.getByText("0 membre", { exact: true })).toBeVisible();
  await chantres.getByRole("button", { name: "Demander à rejoindre Chantres (fictif)" }).click();
  await expect(chantres.getByText("En attente", { exact: true })).toBeVisible();

  // Le responsable de « Chantres » la voit (avec le nom) et l'accepte
  const responsable = await browser.newPage();
  await seConnecterAdmin(responsable, "departement@test.local");
  await responsable
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Demandes d'adhésion" })
    .click();
  await expect(responsable.getByText("Fidèle Test · Chantres (fictif)")).toBeVisible();
  await responsable
    .getByRole("button", { name: "Accepter : Fidèle Test, Chantres (fictif)" })
    .click();
  await expect(responsable.getByText("Aucune demande en attente.")).toBeVisible();
  await responsable.close();

  // Le fidèle en fait partie ; il le quitte (remis en place)
  await fidele.reload();
  await expect(chantres.getByText("Membre", { exact: true })).toBeVisible();
  await chantres.getByRole("button", { name: "Quitter Chantres (fictif)" }).click();
  await expect(
    chantres.getByRole("button", { name: "Demander à rejoindre Chantres (fictif)" }),
  ).toBeVisible();
  await fidele.close();
});

test("modules : le super admin active puis désactive « Anniversaires » ; le tableau des permissions se lit", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "change des modules partagés : un seul appareil");
  await seConnecterAdmin(page, "superadmin@test.local");
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Accès et modules" })
    .click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/acces");
  await page.mouse.move(900, 500);
  const anniversaires = page.getByRole("listitem").filter({ hasText: "Anniversaires" });
  const interrupteur = anniversaires.getByRole("switch", { name: "Anniversaires" });
  await expect(interrupteur).not.toBeChecked();
  await expect(page).toHaveScreenshot("admin-acces.png");

  // Enregistré dès qu'on le touche ; le message s'affiche en haut, son fil se vide, puis il disparaît
  await interrupteur.check();
  const message = bandeau(page).getByText("Module mis à jour.");
  await expect(message).toBeVisible();
  await expect(page.locator('[data-slot="annonce-duree"]')).toBeVisible();
  expect((await message.boundingBox())!.y).toBeLessThan(150);
  await expect(message).toHaveCount(0, { timeout: 10_000 });
  await page.reload();
  await expect(interrupteur).toBeChecked();
  // Éteindre demande de confirmer : « Annuler » et Échap ne changent rien
  await interrupteur.click();
  await anniversaires.getByRole("button", { name: "Annuler" }).click();
  await expect(interrupteur).toBeChecked();
  await interrupteur.click();
  const desactiver = anniversaires.getByRole("button", { name: "Désactiver « Anniversaires »" });
  await expect(desactiver).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(desactiver).toHaveCount(0);
  await expect(interrupteur).toBeChecked();
  await expect(message).toHaveCount(0);
  await page.reload();
  await expect(interrupteur).toBeChecked();
  await interrupteur.click();
  await desactiver.click();
  await expect(message).toBeVisible();
  await page.reload();
  await expect(interrupteur).not.toBeChecked();

  // Le tableau des permissions : le cadenas des dons nominatifs pour l'accueil
  const tableau = page.getByRole("table");
  const ligne = tableau.getByRole("row", { name: /Voir les dons nominatifs/ });
  await expect(ligne.getByRole("cell").nth(4)).toHaveText("Protégé");
});

test("le média : ni « Accès et modules » ni « Demandes d'adhésion » dans le menu", async ({
  page,
}) => {
  // media@ plutôt que accueil@ : moins de connexions simultanées sur le même compte de test
  await seConnecterAdmin(page, "media@test.local");
  const menu = page.getByRole("navigation", { name: "Administration" });
  await expect(menu.getByRole("link", { name: "Accès et modules" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Demandes d'adhésion" })).toHaveCount(0);
});
