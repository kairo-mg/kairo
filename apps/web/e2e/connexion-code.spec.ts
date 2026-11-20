import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// V02-07 · Le vrai parcours de connexion : courriel, code lu dans Mailpit (le serveur de courriels de test de Supabase
// local), accueil, déconnexion. Et les cas refusés : courriel inconnu (même réponse), code faux, compte d'une autre
// communauté.
//
// - Seulement sur l'ordinateur (« desktop ») : un même compte ne peut pas demander deux codes en même temps sur trois
//   navigateurs (chaque nouveau code remplace le précédent). L'écran lui-même est vérifié sur les trois appareils
//   (connexion.spec.ts).
// - En série : les tests lisent la même boîte de courriels.
test.skip(
  ({ isMobile }) => isMobile,
  "un seul navigateur pour un parcours qui envoie des courriels",
);
test.describe.configure({ mode: "serial" });

const MAILPIT = "http://127.0.0.1:54324/api/v1";
type Message = { ID: string; Created: string; Subject: string; To: { Address: string }[] };

// Le dernier courriel reçu par une adresse APRÈS un instant donné (on attend qu'il arrive, 15 s au plus)
async function dernierCourriel(
  adresse: string,
  depuis: number,
): Promise<{ code: string; lien: string; sujet: string } | null> {
  for (let essai = 0; essai < 30; essai++) {
    const liste = (await (await fetch(`${MAILPIT}/messages`)).json()) as { messages: Message[] };
    // Tous les courriels reçus par cette adresse depuis la demande : d'autres tests lui en envoient en parallèle (les
    // avis de rôle de V02-14, par exemple) ; seul celui qui contient un code et un lien de connexion compte
    const messages = liste.messages.filter(
      (m) => m.To.some((d) => d.Address === adresse) && Date.parse(m.Created) >= depuis - 1000,
    );
    for (const message of messages) {
      const detail = (await (await fetch(`${MAILPIT}/message/${message.ID}`)).json()) as {
        Text: string;
      };
      const code = /\b(\d{6})\b/.exec(detail.Text)?.[1];
      const lien = /(http:\/\/[^\s)]+\/auth\/confirmer\?[^\s)]+)/.exec(detail.Text)?.[1];
      if (code && lien) return { code, lien, sujet: message.Subject };
    }
    await new Promise((resoudre) => setTimeout(resoudre, 500));
  }
  return null;
}

async function demanderCode(page: Page, adresse: string): Promise<number> {
  await page.goto("http://vdh.localhost:3000/connexion");
  const depuis = Date.now();
  await page.getByLabel("Courriel").fill(adresse);
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await expect(page.getByRole("heading", { name: "Saisissez votre code" })).toBeVisible();
  return depuis;
}

test("fidèle : code reçu par courriel, accueil, puis déconnexion", async ({ page, context }) => {
  const depuis = await demanderCode(page, "fidele@test.local");
  await expect(page.getByLabel("Code de connexion")).toBeFocused();

  const courriel = await dernierCourriel("fidele@test.local", depuis);
  expect(courriel, "le courriel de connexion arrive dans Mailpit").not.toBeNull();
  // V02-15 : envoyé par le crochet de l'application, aux couleurs (et au nom) de la communauté
  expect(courriel!.sujet).toBe("Votre code de connexion · Vases d'honneur");
  await page.getByLabel("Code de connexion").fill(courriel!.code);
  await page.getByRole("button", { name: "Me connecter" }).click();

  await expect(page).toHaveURL("http://vdh.localhost:3000/");
  await expect(page.getByRole("heading", { level: 1, name: "Bonjour, Fidèle" })).toBeVisible();

  // La session est un cookie HttpOnly, sans Domain (décision 24)
  const session = (await context.cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(session.length).toBeGreaterThan(0);
  for (const cookie of session) {
    expect(cookie.httpOnly, cookie.name).toBe(true);
    expect(cookie.domain, cookie.name).toBe("vdh.localhost");
    expect(cookie.sameSite, cookie.name).toBe("Lax");
  }
  // Une session ouverte sur Vases d'honneur n'est pas envoyée à une autre communauté
  expect(
    (await context.cookies("http://eglise-test.localhost:3000")).filter((c) =>
      c.name.startsWith("sb-"),
    ),
  ).toEqual([]);

  // Déjà connecté : la page de connexion renvoie à l'accueil
  await page.goto("http://vdh.localhost:3000/connexion");
  await expect(page).toHaveURL("http://vdh.localhost:3000/");

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL("http://vdh.localhost:3000/connexion");
  await page.goto("http://vdh.localhost:3000/");
  await expect(page).toHaveURL("http://vdh.localhost:3000/connexion");
});

test("le lien du courriel connecte aussi", async ({ page }) => {
  const depuis = await demanderCode(page, "fidele@test.local");
  const courriel = await dernierCourriel("fidele@test.local", depuis);
  expect(courriel).not.toBeNull();
  await page.goto(courriel!.lien);
  await expect(page).toHaveURL("http://vdh.localhost:3000/");
  await expect(page.getByRole("heading", { level: 1, name: "Bonjour, Fidèle" })).toBeVisible();
  await page.getByRole("button", { name: "Se déconnecter" }).click();
});

test("courriel inconnu : EXACTEMENT la même réponse, et aucun courriel n'est envoyé", async ({
  page,
}) => {
  const depuis = await demanderCode(page, "personne@test.local");
  await expect(
    page.getByText(
      "Si un compte existe pour personne@test.local, un code à 6 chiffres vient d'y être envoyé.",
    ),
  ).toBeVisible();
  const liste = (await (await fetch(`${MAILPIT}/messages`)).json()) as { messages: Message[] };
  expect(
    liste.messages.filter(
      (m) =>
        m.To.some((d) => d.Address === "personne@test.local") &&
        Date.parse(m.Created) >= depuis - 1000,
    ),
  ).toEqual([]);
});

test("code faux : refusé, la personne peut réessayer", async ({ page }) => {
  await demanderCode(page, "fidele@test.local");
  await page.getByLabel("Code de connexion").fill("000000");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce code n'est pas valide ou a expiré. Vérifiez-le, ou demandez un nouveau code.",
  );
  await expect(page.getByLabel("Code de connexion")).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Utiliser un autre courriel" }).click();
  await expect(page.getByLabel("Courriel")).toBeVisible();
});

test("compte d'une AUTRE communauté : code juste, mais aucune fiche ici, donc pas de session", async ({
  page,
  context,
}) => {
  const depuis = await demanderCode(page, "fidele-test@test.local");
  const courriel = await dernierCourriel("fidele-test@test.local", depuis);
  expect(courriel).not.toBeNull();
  await page.getByLabel("Code de connexion").fill(courriel!.code);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce compte n'a pas de fiche à Vases d'honneur. Adressez-vous à l'accueil de votre église.",
  );
  await page.goto("http://vdh.localhost:3000/");
  await expect(page).toHaveURL("http://vdh.localhost:3000/connexion");
  // La session a été fermée : aucun cookie de session ne reste valide
  for (const cookie of (await context.cookies()).filter((c) => c.name.startsWith("sb-"))) {
    expect(cookie.value, cookie.name).toBe("");
  }
});

test("lien trafiqué : refusé, avec un message clair", async ({ page }) => {
  await page.goto(
    "http://vdh.localhost:3000/auth/confirmer?token_hash=0000000000000000000000&type=email",
  );
  await expect(page).toHaveURL("http://vdh.localhost:3000/connexion?erreur=lien");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Ce lien de connexion n'est plus valable. Demandez un nouveau code.",
  );
});
