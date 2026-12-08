import { expect, test } from "../fixtures";
import { dernierCourriel } from "../mailpit";
import { seConnecterAdmin } from "./aides";
const BASE = "http://vdh.localhost:3000";
test("invitation : saisie puis validation par l'accueil avant connexion", async ({
  page,
  browser,
}, info) => {
  test.slow();
  test.skip(info.project.name !== "desktop", "données partagées : desktop seulement");
  const email = `invitation-fidele-${Date.now()}@test.local`;
  await seConnecterAdmin(page, "accueil@test.local");
  await page.goto(`${BASE}/admin/fideles/inviter`);
  // L’historique varie entre deux passages ; le formulaire reste la référence visuelle stable.
  const form = page.locator("form").filter({ has: page.getByLabel("Courriel", { exact: true }) });
  await expect(form).toHaveScreenshot("member-invitations.png");
  await page.getByLabel("Courriel", { exact: true }).fill(email);
  await page.getByLabel("Validation après saisie").selectOption("oui");
  await page.getByRole("button", { name: "Envoyer l’invitation" }).click();
  await expect(page.getByRole("status")).toContainText("Demande traitée.");
  const list = (await (await fetch("http://127.0.0.1:54324/api/v1/messages")).json()) as {
    messages: { ID: string; To: { Address: string }[] }[];
  };
  const mail = list.messages.find((m) => m.To.some((to) => to.Address === email));
  expect(mail).toBeDefined();
  const detail = (await (
    await fetch(`http://127.0.0.1:54324/api/v1/message/${mail!.ID}`)
  ).json()) as { Text: string };
  const link = detail.Text.match(
    /http:\/\/vdh\.localhost:3000\/invitation\?jeton=[A-Za-z0-9_-]{43}/,
  )?.[0];
  expect(link).toBeDefined();
  const guest = await browser.newContext();
  const member = await guest.newPage();
  await member.goto(link!);
  await expect(member).toHaveURL(`${BASE}/inscription`);
  await expect(member.getByLabel("Courriel ou téléphone")).toHaveValue(email);
  await member.getByLabel("Prénom").fill("Invitation");
  await member.getByLabel("Nom", { exact: true }).fill("Fictive");
  await member.getByRole("button", { name: "Femme", exact: true }).click();
  await member.getByLabel("Comment avez-vous connu l'église ?").selectOption("friend");
  await member.getByRole("button", { name: "Continuer", exact: true }).click();
  await member.getByRole("button", { name: "Continuer", exact: true }).click();
  await member.getByRole("checkbox").check();
  await member.getByRole("button", { name: "Créer ma fiche" }).click();
  await expect(member.getByRole("heading", { name: "Votre demande a été reçue" })).toBeVisible();
  await member.getByRole("button", { name: "Comment ajouter cette page ?" }).click();
  await expect(member.getByText("Sur iPhone :", { exact: false })).toBeVisible();
  await member.getByRole("button", { name: "Plus tard" }).click();
  await expect(
    member.getByRole("region", { name: "Retrouver votre église facilement" }),
  ).toHaveCount(0);
  await page.reload();
  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row).toContainText("Fiche saisie, compte en attente de validation.");
  await row.getByRole("button", { name: "Valider et ouvrir le compte" }).click();
  await expect(row).toContainText("Validation accordée.");
  await member.goto(link!);
  await expect(member).toHaveURL(/raison=scan/);
  await member.goto(`${BASE}/connexion`);
  await member.getByLabel("Courriel", { exact: true }).fill(email);
  const since = Date.now();
  await member.getByRole("button", { name: "Recevoir mon code" }).click();
  const otp = await dernierCourriel(email, since);
  expect(otp).not.toBeNull();
  await member.getByLabel("Code de connexion").fill(otp!.code);
  await member.getByRole("button", { name: "Me connecter" }).click();
  await expect(member).toHaveURL(`${BASE}/`);
  await expect(member.getByRole("heading", { level: 1 })).toContainText("Invitation");
  await guest.close();
});
