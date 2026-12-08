import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { codeTotp, codeTotpFaux } from "../totp";
import { etapeMotDePasse, seConnecterAdmin } from "./aides";

// V02-10 · Le parcours complet : le super admin invite → le courriel arrive (Mailpit) → la personne choisit son mot de
// passe → inscrit sa double authentification (le code est calculé ici, comme par le téléphone) → reçoit ses 10 codes
// de secours → arrive dans l'administration. Puis le lien ne sert plus, et la connexion par mot de passe fonctionne.
// Ordinateur et tablette (une adresse propre à chaque appareil et à chaque passage).
test.skip(({ isMobile }) => isMobile, "parcours de l'administration : ordinateur et tablette");

const MAILPIT = "http://127.0.0.1:54324/api/v1";
type Message = { ID: string; To: { Address: string }[] };

async function lienDInvitation(adresse: string): Promise<string> {
  for (let essai = 0; essai < 30; essai++) {
    const liste = (await (await fetch(`${MAILPIT}/messages`)).json()) as { messages: Message[] };
    const message = liste.messages.find((m) => m.To.some((d) => d.Address === adresse));
    if (message) {
      const { Text } = (await (await fetch(`${MAILPIT}/message/${message.ID}`)).json()) as {
        Text: string;
      };
      const lien =
        /(http:\/\/vdh\.localhost:3000\/admin\/invitation\?jeton=[A-Za-z0-9_-]{43})/.exec(
          Text,
        )?.[1];
      if (lien) return lien;
    }
    await new Promise((resoudre) => setTimeout(resoudre, 500));
  }
  throw new Error("le courriel d'invitation n'est pas arrivé");
}

async function inviter(page: Page, adresse: string) {
  await seConnecterAdmin(page, "superadmin@test.local");
  await page.goto("http://vdh.localhost:3000/admin/invitations");
  await page.getByLabel("Prénom").fill("Nouvelle");
  await page.getByLabel("Nom", { exact: true }).fill("Accueil");
  await page.getByLabel("Courriel").fill(adresse);
  await page.getByLabel("Rôle").selectOption("welcome");
  await page.getByRole("button", { name: "Envoyer l'invitation" }).click();
  await expect(page.getByRole("status")).toHaveText(`Invitation envoyée à ${adresse}.`);
}

test("invitation → mot de passe → double authentification → codes de secours → administration", async ({
  browser,
}, info) => {
  // Le parcours entier (invitation, activation, connexion, code de secours, nouveau téléphone) : plus de 30 s sous charge
  test.slow();
  const adresse = `active-${info.project.name}-${Date.now()}@test.local`;
  const motDePasse = "une phrase facile à retenir";

  const superAdmin = await browser.newPage();
  await inviter(superAdmin, adresse);
  const lien = await lienDInvitation(adresse);
  await superAdmin.close();

  // La personne invitée, sur son propre navigateur
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  await page.goto(lien);
  await expect(page.getByRole("heading", { level: 1, name: "Activer mon compte" })).toBeVisible();
  await expect(
    page.getByText(
      "Bonjour Nouvelle, une invitation vous attend pour l'administration de Vases d'honneur, avec le rôle : Accueil.",
    ),
  ).toBeVisible();

  // Étape 1 : un mot de passe trop court est refusé, puis le bon
  await page.getByLabel("Mot de passe", { exact: true }).fill("trop court");
  await page.getByLabel("Confirmer le mot de passe").fill("trop court");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Le mot de passe doit avoir au moins 12 caractères et ne pas contenir votre courriel.",
  );
  await page.getByLabel("Mot de passe", { exact: true }).fill(motDePasse);
  await page.getByLabel("Confirmer le mot de passe").fill(motDePasse);
  await page.getByRole("button", { name: "Continuer" }).click();

  // Étape 2 : le code QR, la clé écrite en toutes lettres, un code faux puis le bon
  await expect(page.getByText("Étape 2 sur 3 · Double authentification")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Code QR à scanner avec votre application d'authentification" }),
  ).toBeVisible();
  const cle = (await page.getByTestId("cle-totp").textContent())?.trim() ?? "";
  expect(cle).toMatch(/^[A-Z2-7]{16,}$/);
  await page.getByLabel("Code à 6 chiffres").fill(codeTotpFaux(cle));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Ce code n'est pas valide.",
  );
  await page.getByLabel("Code à 6 chiffres").fill(codeTotp(cle));
  await page.getByRole("button", { name: "Vérifier" }).click();

  // Étape 3 : dix codes de secours, puis l'administration
  await expect(page.getByText("Étape 3 sur 3 · Codes de secours")).toBeVisible();
  const codes = page.getByRole("listitem");
  await expect(codes).toHaveCount(10);
  await expect(codes.first()).toHaveText(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
  const codeDeSecours = (await codes.first().textContent())?.trim() ?? "";
  await page
    .getByRole("link", { name: "J'ai noté mes codes, entrer dans l'administration" })
    .click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/admin");
  await expect(page.getByText("Bonjour, Nouvelle.")).toBeVisible();

  // Le lien ne sert plus (usage unique)
  await page.goto(lien);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Ce lien d'invitation n'est plus valable",
  );
  await contexte.close();

  // Et la connexion de l'administration fonctionne : mot de passe, puis le code de SON application
  const ensuite = await browser.newPage();
  await seConnecterAdmin(ensuite, adresse, cle, motDePasse);
  await ensuite.getByRole("button", { name: "Se déconnecter" }).click();
  // La purge IndexedDB précède la navigation : attendre sa fin avant de démarrer une autre connexion.
  await expect(ensuite).toHaveURL("http://vdh.localhost:3000/admin/connexion");

  // Téléphone perdu (V02-11) : un code de secours, une seule fois ; l'ancien TOTP ne sert plus ; un nouveau est
  // configuré, avec de nouveaux codes de secours
  await etapeMotDePasse(ensuite, adresse, motDePasse);
  await ensuite
    .getByRole("button", { name: "J'ai perdu mon téléphone : utiliser un code de secours" })
    .click();
  await ensuite.getByLabel("Code de secours").fill(codeDeSecours.toLowerCase());
  await ensuite.getByRole("button", { name: "Utiliser ce code" }).click();
  await expect(
    ensuite.getByRole("heading", { name: "Configurer la double authentification" }),
  ).toBeVisible();
  const nouvelleCle = (await ensuite.getByTestId("cle-totp").textContent())?.trim() ?? "";
  expect(nouvelleCle).not.toBe(cle);
  await ensuite.getByLabel("Code", { exact: true }).fill(codeTotp(nouvelleCle));
  await ensuite.getByRole("button", { name: "Vérifier" }).click();
  await expect(
    ensuite.getByRole("heading", { name: "Vos nouveaux codes de secours" }),
  ).toBeVisible();
  await expect(ensuite.getByRole("listitem")).toHaveCount(10);
  await ensuite
    .getByRole("link", { name: "J'ai noté mes codes, entrer dans l'administration" })
    .click();
  await expect(ensuite).toHaveURL("http://vdh.localhost:3000/admin");
  await ensuite.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(ensuite).toHaveURL("http://vdh.localhost:3000/admin/connexion");

  // Le même code de secours ne sert pas deux fois ; l'ANCIEN téléphone (ancienne clé) n'ouvre plus rien
  await etapeMotDePasse(ensuite, adresse, motDePasse);
  await ensuite
    .getByRole("button", { name: "J'ai perdu mon téléphone : utiliser un code de secours" })
    .click();
  await ensuite.getByLabel("Code de secours").fill(codeDeSecours);
  await ensuite.getByRole("button", { name: "Utiliser ce code" }).click();
  await expect(ensuite.getByRole("main").getByRole("alert")).toHaveText(
    "Ce code de secours n'est pas valide ou a déjà servi.",
  );
  await ensuite.getByRole("button", { name: "Revenir au code de l'application" }).click();
  await ensuite.getByLabel("Code", { exact: true }).fill(codeTotp(cle));
  await ensuite.getByRole("button", { name: "Vérifier" }).click();
  await expect(ensuite.getByRole("main").getByRole("alert")).toContainText(
    "Ce code n'est pas valide.",
  );
  await ensuite.getByLabel("Code", { exact: true }).fill(codeTotp(nouvelleCle));
  await ensuite.getByRole("button", { name: "Vérifier" }).click();
  await expect(ensuite).toHaveURL("http://vdh.localhost:3000/admin");
  await ensuite.close();
});

test("un lien trafiqué ou inconnu : un message clair, rien de l'invitation", async ({ page }) => {
  await page.goto(`http://vdh.localhost:3000/admin/invitation?jeton=${"x".repeat(43)}`);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Ce lien d'invitation n'est plus valable",
  );
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveCount(0);
  await page.goto("http://vdh.localhost:3000/admin/invitation?jeton=pas-un-jeton");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Ce lien d'invitation n'est plus valable",
  );
});
