import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";

// V02-09 · Le super admin invite un responsable : le courriel arrive dans Mailpit avec un lien personnel, l'invitation
// est en attente, puis il l'annule. L'accueil n'a pas ce droit. L'activation par le lien arrive avec V02-10.
const MOT_DE_PASSE = "mot-de-passe-de-test-local";
const MAILPIT = "http://127.0.0.1:54324/api/v1";
type Message = { ID: string; Created: string; Subject: string; To: { Address: string }[] };

async function seConnecter(page: Page, email: string) {
  await page.goto("http://vdh.localhost:3000/admin/connexion");
  await page.getByLabel("Courriel").fill(email);
  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
}

async function courrielPour(adresse: string): Promise<{ sujet: string; texte: string } | null> {
  for (let essai = 0; essai < 30; essai++) {
    const liste = (await (await fetch(`${MAILPIT}/messages`)).json()) as { messages: Message[] };
    const message = liste.messages.find((m) => m.To.some((d) => d.Address === adresse));
    if (message) {
      const detail = (await (await fetch(`${MAILPIT}/message/${message.ID}`)).json()) as {
        Text: string;
      };
      return { sujet: message.Subject, texte: detail.Text };
    }
    await new Promise((resoudre) => setTimeout(resoudre, 500));
  }
  return null;
}

test("super admin : invite, le courriel part avec un lien personnel, puis il annule", async ({
  page,
}, info) => {
  // Une adresse propre à ce passage et à ce navigateur (les tests tournent en parallèle sur quatre appareils)
  const adresse = `invite-${info.project.name}-${Date.now()}@test.local`;
  await seConnecter(page, "superadmin@test.local");
  await page.getByRole("link", { name: "Inviter un responsable" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Inviter un responsable" }),
  ).toBeVisible();

  await page.getByLabel("Prénom").fill("Nouvelle");
  await page.getByLabel("Nom", { exact: true }).fill("Accueil");
  await page.getByLabel("Courriel").fill(adresse);
  await page.getByLabel("Rôle").selectOption("welcome");
  await page.getByRole("button", { name: "Envoyer l'invitation" }).click();
  await expect(page.getByRole("status")).toHaveText(`Invitation envoyée à ${adresse}.`);

  // Le courriel : le lien personnel vers l'activation, sur l'adresse de la communauté
  const courriel = await courrielPour(adresse);
  expect(courriel, "le courriel d'invitation arrive dans Mailpit").not.toBeNull();
  expect(courriel!.sujet).toBe("Invitation à l'administration de Vases d'honneur");
  expect(courriel!.texte).toMatch(
    /http:\/\/vdh\.localhost:3000\/admin\/invitation\?jeton=[A-Za-z0-9_-]{43}/,
  );
  expect(courriel!.texte).toContain("avec le rôle : Accueil");

  // En attente, avec sa date d'expiration ; puis annulée
  const ligne = page.getByRole("listitem").filter({ hasText: adresse });
  await expect(ligne).toContainText("Nouvelle Accueil");
  await expect(ligne).toContainText("Expire le");
  await ligne.getByRole("button", { name: "Annuler l'invitation de Nouvelle Accueil" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: adresse })).toHaveCount(0);
});

test("accueil : n'invite pas (seul le super admin invite)", async ({ page }) => {
  await seConnecter(page, "accueil@test.local");
  await page.goto("http://vdh.localhost:3000/admin/invitations");
  await expect(
    page.getByText("Seul le super admin de l'église invite de nouveaux responsables."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Envoyer l'invitation" })).toHaveCount(0);
});

test("sans session : la page mène à la connexion de l'administration", async ({ page }) => {
  await page.goto("http://vdh.localhost:3000/admin/invitations");
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin/connexion");
});
