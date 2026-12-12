import path from "node:path";
import { bandeau, expect, test } from "../fixtures";
import { CLE_TOTP_TEST, MOT_DE_PASSE_TEST, ORIGINE_VDH, seConnecterAdmin } from "./aides";

const ORIGINE_TEST = "http://eglise-test.localhost:3000";

// V02-14 · Les rôles (décision 21) : le super admin PROPOSE un rôle sensible, le pasteur principal confirme, puis le
// retire ; chacun reçoit l'avis par courriel (Mailpit). L'accueil n'a ni l'écran ni les boutons.
// Le parcours qui CHANGE des rôles ne tourne que sur l'ordinateur : il agit sur des comptes de test partagés, et quatre
// appareils en parallèle se marcheraient dessus. Il remet tout en place à la fin (proposition décidée, rôle retiré).
const MAILPIT = "http://127.0.0.1:54324/api/v1";
type Message = { ID: string; Created: string; Subject: string; To: { Address: string }[] };

// Le dernier avis « Changement de rôle » reçu par cette adresse après « depuis », avec son texte
async function avisPour(adresse: string, depuis: number, contient: string): Promise<string | null> {
  for (let essai = 0; essai < 30; essai++) {
    const liste = (await (await fetch(`${MAILPIT}/messages`)).json()) as { messages: Message[] };
    for (const message of liste.messages) {
      if (!message.To.some((d) => d.Address === adresse)) continue;
      if (!message.Subject.startsWith("Changement de rôle")) continue;
      if (Date.parse(message.Created) < depuis) continue;
      const { Text } = (await (await fetch(`${MAILPIT}/message/${message.ID}`)).json()) as {
        Text: string;
      };
      if (Text.includes(contient)) return Text;
    }
    await new Promise((resoudre) => setTimeout(resoudre, 500));
  }
  return null;
}

test("le super admin propose « Trésorier », le pasteur principal confirme puis retire ; avis à chacun", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "change des rôles partagés : un seul appareil");
  test.slow();
  const debut = Date.now() - 2000;

  // 1. Le super admin : « Pasteur » et « Trésorier » ne s'ATTRIBUENT pas, ils se PROPOSENT
  const superAdmin = await browser.newPage();
  await seConnecterAdmin(superAdmin, "superadmin@test.local");
  await superAdmin
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: "Rôles" })
    .click();
  await expect(superAdmin).toHaveURL("http://vdh.localhost:3000/admin/roles");
  const donner = superAdmin.getByRole("region", { name: "Donner un rôle" });
  await expect(donner.getByLabel("Rôle").locator("option")).toHaveText([
    "Choisir un rôle",
    "Super admin",
    "Média",
    "Accueil",
  ]);
  const proposer = superAdmin.getByRole("region", { name: "Proposer un rôle sensible" });
  await proposer.getByLabel("Personne").selectOption({ label: "Fidèle Test" });
  await proposer.getByLabel("Rôle").selectOption({ label: "Trésorier" });
  await proposer.getByRole("button", { name: "Proposer au pasteur principal" }).click();
  await expect(bandeau(superAdmin).getByText("Proposition envoyée.")).toBeVisible();
  const enAttente = superAdmin.getByRole("region", { name: "Propositions en attente" });
  await expect(enAttente.getByText("Trésorier pour Fidèle Test")).toBeVisible();
  await expect(enAttente.getByText("En attente du pasteur principal")).toBeVisible();
  // Il ne peut ni confirmer, ni transférer le rôle de pasteur principal
  await expect(enAttente.getByRole("button", { name: /^Confirmer/ })).toHaveCount(0);
  await expect(
    superAdmin.getByRole("region", { name: "Transférer le rôle de pasteur principal" }),
  ).toHaveCount(0);
  // Avis : au pasteur principal et à la personne
  expect(
    await avisPour("pasteur@test.local", debut, "propose le rôle « Trésorier » pour Fidèle Test"),
  ).not.toBeNull();
  expect(
    await avisPour("fidele@test.local", debut, "propose le rôle « Trésorier » pour Fidèle Test"),
  ).not.toBeNull();
  await superAdmin.close();

  // 2. Le pasteur principal confirme : le rôle est écrit
  const pasteur = await browser.newPage();
  await seConnecterAdmin(pasteur, "pasteur@test.local");
  await pasteur.goto("http://vdh.localhost:3000/admin/roles");
  const propositions = pasteur.getByRole("region", { name: "Propositions en attente" });
  await expect(propositions.getByText("Trésorier pour Fidèle Test")).toBeVisible();
  // V03-10 : le périmètre d'un rôle de groupe est affiché
  await expect(
    pasteur
      .getByRole("region", { name: "Qui a quel rôle" })
      .getByText("Responsable de tribu · Tribu 1"),
  ).toBeVisible();
  await expect(pasteur).toHaveScreenshot("admin-roles-pasteur-principal.png", {
    stylePath: path.join(__dirname, "captures", "roles-sans-donnees.css"),
  });
  await propositions
    .getByRole("button", { name: "Confirmer : Trésorier pour Fidèle Test" })
    .click();
  await expect(propositions.getByText("Aucune proposition en attente.")).toBeVisible();
  const liste = pasteur.getByRole("region", { name: "Qui a quel rôle" });
  await expect(
    liste.getByRole("button", { name: "Retirer le rôle « Trésorier » de Fidèle Test" }),
  ).toBeVisible();
  expect(
    await avisPour("fidele@test.local", debut, "« Trésorier » a été attribué à Fidèle Test"),
  ).not.toBeNull();

  // Son propre rôle de pasteur principal n'a pas de bouton « Retirer » : il se transfère
  await expect(liste.getByRole("button", { name: /de Pasteur Test$/ })).toHaveCount(0);

  // 3. Il le retire : remis en place pour le prochain passage
  await liste.getByRole("button", { name: "Retirer le rôle « Trésorier » de Fidèle Test" }).click();
  // Lot U · Retirer demande une confirmation
  await liste
    .getByRole("button", { name: "Confirmer : Retirer le rôle « Trésorier » de Fidèle Test" })
    .click();
  await expect(
    liste.getByRole("button", { name: "Retirer le rôle « Trésorier » de Fidèle Test" }),
  ).toHaveCount(0);
  expect(
    await avisPour("fidele@test.local", debut, "« Trésorier » a été retiré à Fidèle Test"),
  ).not.toBeNull();
  await pasteur.close();
});

test("l'accueil : ni « Rôles » dans le menu, ni boutons sur l'écran", async ({ page }) => {
  await seConnecterAdmin(page, "accueil@test.local");
  await expect(
    page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Rôles" }),
  ).toHaveCount(0);
  await page.goto("http://vdh.localhost:3000/admin/roles");
  await expect(
    page.getByText("Seuls le super admin et le pasteur principal de l'église gèrent les rôles."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Donner|Proposer|Retirer|Transférer/ }),
  ).toHaveCount(0);
});

// Lot R2 · Sans pasteur principal, les rôles qu'il est seul à donner ne se proposent pas : un avis l'explique.
// Lecture seule, sur tous les appareils : eglise-test n'a pas de pasteur principal (seed.sql), saint-hyacinthe en a un.
test("sans pasteur principal : un avis explique pourquoi, et rien ne se propose", async ({
  page,
}) => {
  await seConnecterAdmin(
    page,
    "superadmin-test@test.local",
    CLE_TOTP_TEST,
    MOT_DE_PASSE_TEST,
    ORIGINE_TEST,
  );
  await page.goto(`${ORIGINE_TEST}/admin/roles`);
  await expect(
    page.getByRole("region", { name: "Cette église n'a pas encore de pasteur principal" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Donner un rôle" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Proposer un rôle sensible" })).toHaveCount(0);

  await page.goto(`${ORIGINE_TEST}/admin/invitations`);
  await expect(page.getByText("Cette église n'a pas encore de pasteur principal")).toBeVisible();
});

test("avec un pasteur principal : pas d'avis, la proposition reste possible", async ({ page }) => {
  await seConnecterAdmin(page, "superadmin@test.local");
  await page.goto(`${ORIGINE_VDH}/admin/roles`);
  await expect(page.getByRole("region", { name: "Proposer un rôle sensible" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Cette église n'a pas encore de pasteur principal" }),
  ).toHaveCount(0);
  await page.goto(`${ORIGINE_VDH}/admin/invitations`);
  await expect(page.getByText("Cette église n'a pas encore de pasteur principal")).toHaveCount(0);
});
