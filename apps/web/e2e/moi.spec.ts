import { qrToken, qrWindow } from "../../../packages/core/src/qr";
import { connecterFidele } from "./connexion-fidele";
import { expect, test } from "./fixtures";
import { MAILPIT, type Message } from "./mailpit";

// Lot 26 · « Moi » : parcours (V06-22), enregistrés et fiche (V06-25), réglages de la personne (V06-26).
// Comptes fictifs à part (seed.sql, lot 26) : moi-fidele@ (« Espérance Test », Montréal, assemblée, Tribu Nord, aucun
// département) et suppression-fidele@ (« Partante Test »), qui supprime son compte : ce second test n'est pas rejouable
// sans `pnpm db:reset` (la CI part toujours d'une base neuve).
const BASE = "http://vdh.localhost:3000";

test("parcours, enregistrés, fiche modifiable, anniversaire, mes données", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil (ordinateur)");
  await connecterFidele(page, "moi-fidele@test.local");

  // V06-25 · Enregistrer le verset du jour (rejouable : on le retire s'il l'est déjà)
  const verset = page.getByRole("region", { name: "Verset du jour" });
  const bouton = verset.getByRole("button", { name: /Enregistr/ });
  if ((await bouton.getAttribute("aria-pressed")) === "true") {
    await bouton.click();
    await expect(verset.getByRole("button", { name: "Enregistrer" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  }
  await verset.getByRole("button", { name: "Enregistrer" }).click();
  await expect(verset.getByRole("button", { name: "Enregistré" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // V06-22 · Le parcours
  await page.goto(`${BASE}/moi`);
  await expect(page.getByRole("link", { name: "Parcours" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const mois = page.getByRole("region", { name: /en bref/ });
  await expect(mois).toContainText("présences");
  await expect(mois).toContainText("verset gardé");
  await expect(mois.getByRole("listitem")).toHaveCount(12);
  const etape = page.getByRole("region", { name: "Rejoindre un département" });
  await expect(etape.getByRole("link", { name: "Voir" })).toHaveAttribute("href", "/eglise");
  await expect(page.getByText("Votre parcours est privé")).toBeVisible();
  await page.screenshot({
    path: `tmp/captures/moi-parcours-${info.project.name}.png`,
    fullPage: true,
  });

  // Les enregistrés, puis retirer
  await page.getByRole("link", { name: "Enregistrés" }).click();
  await expect(page).toHaveURL(`${BASE}/moi?onglet=enregistres`);
  const liste = page.getByRole("region", { name: "Enregistrés" });
  await expect(liste.getByRole("article")).toHaveCount(1);
  await expect(liste).toContainText("Verset");
  await liste.getByRole("button", { name: "Retirer" }).click();
  await expect(liste).toContainText("Rien d'enregistré pour l'instant.");

  // La fiche modifiable
  await page.getByRole("link", { name: "Fiche", exact: true }).click();
  await expect(page.getByRole("region", { name: "Ma fiche" })).toContainText(
    "Tribu Nord (fictive)",
  );
  await page.getByLabel("Téléphone").fill("+1 450 555 0177");
  // Une liste déroulante : changer de valeur à chaque passage (le test se rejoue sur le même compte)
  const sexe = (await page.getByLabel("Sexe").inputValue()) === "female" ? "male" : "female";
  await page.getByLabel("Sexe").selectOption(sexe);
  await page.getByRole("button", { name: "Enregistrer ma fiche" }).click();
  await expect(page.getByText("Votre fiche est enregistrée.")).toBeVisible();
  // Sans recharger : les champs gardent la valeur envoyée (React 19 remettait les listes à l'ancienne valeur)
  await expect(page.getByLabel("Sexe")).toHaveValue(sexe);
  await expect(page.getByLabel("Téléphone")).toHaveValue("+1 450 555 0177");
  await page.reload();
  await expect(page.getByLabel("Sexe")).toHaveValue(sexe);
  await expect(page.getByLabel("Téléphone")).toHaveValue("+1 450 555 0177");
  await page.getByLabel("Téléphone").fill("pas un numéro");
  await page.getByRole("button", { name: "Enregistrer ma fiche" }).click();
  // L'échec est écrit sous le bouton (role="alert") ET dans le bandeau rouge : on lit celui du formulaire
  await expect(page.getByRole("alert").filter({ hasText: "Vérifiez les champs" })).toBeVisible();

  // V06-26 · Réglages : anniversaire, mes données
  await page.goto(`${BASE}/moi/reglages`);
  await page.getByLabel("Qui est prévenu de mon anniversaire").selectOption("nobody");
  await expect(page.getByText("Votre choix est enregistré.")).toBeVisible();
  await expect(page.getByLabel("Qui est prévenu de mon anniversaire")).toHaveValue("nobody");
  await page.reload();
  await expect(page.getByLabel("Qui est prévenu de mon anniversaire")).toHaveValue("nobody");
  await page.getByLabel("Qui est prévenu de mon anniversaire").selectOption("leaders");
  await expect(page.getByText("Votre choix est enregistré.")).toBeVisible();

  await page.getByRole("link", { name: "Télécharger mes données" }).click();
  await expect(page).toHaveURL(`${BASE}/moi/donnees`);
  await expect(page.getByRole("region", { name: "En résumé" })).toContainText(
    "moi-fidele@test.local",
  );
  await expect(page.getByText("Les notes et visites pastorales ne figurent pas")).toBeVisible();
  const [telechargement] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Télécharger le fichier complet (JSON)" }).click(),
  ]);
  expect(telechargement.suggestedFilename()).toBe("mes-donnees-vdh.json");
  const contenu = JSON.parse(
    await (await import("node:fs/promises")).readFile((await telechargement.path())!, "utf8"),
  );
  expect(contenu.person.email).toBe("moi-fidele@test.local");
  expect(contenu.not_included).toContain("pastoral_notes");

  // Audit de l'app fidèle · Un fidèle déjà connecté qui scanne le code de l'entrée n'arrive jamais sur l'accueil de
  // l'inscription : sur Présence, avec le culte à confirmer, ou avec « Aucun culte n'est ouvert » hors d'un culte.
  // La clé de TEST locale (scripts/with-supabase-env.mjs), comme qr-entree.spec.ts.
  const jeton = await qrToken(
    "kairo-local-qr-secret-de-test-0123456789",
    { community: "0a000000-0000-4000-8000-000000000001", slug: "montreal" },
    qrWindow(Date.now()),
  );
  await page.goto(`${BASE}/c/montreal?t=${jeton}`, { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/presence/);
  await expect(page.getByRole("link", { name: "Non, créer ma fiche" })).toHaveCount(0);
  if (page.url().includes("raison=hors-culte"))
    await expect(
      page.getByText("Aucun culte n’est ouvert au pointage en ce moment."),
    ).toBeVisible();
});

test("supprimer mon compte : double confirmation, courriel, retour à la connexion", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "un compte : un seul appareil (ordinateur)");
  await connecterFidele(page, "suppression-fidele@test.local");
  await page.goto(`${BASE}/moi/reglages`);
  await page.getByRole("link", { name: "Supprimer mon compte" }).click();
  await expect(page).toHaveURL(`${BASE}/moi/supprimer`);
  await expect(page.getByText("C'est définitif", { exact: false })).toBeVisible();

  // Un nom qui ne correspond pas : refusé, rien n'est supprimé
  await page.getByLabel("Je comprends que la suppression est définitive.").check();
  await page.getByLabel(/tapez votre nom complet/).fill("Quelqu'un Autre");
  await page.getByRole("button", { name: "Supprimer définitivement mon compte" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Cochez la case et tapez votre nom complet exactement.",
  );

  const depuis = Date.now();
  await page.getByLabel("Je comprends que la suppression est définitive.").check();
  await page.getByLabel(/tapez votre nom complet/).fill("Partante Test");
  await page.getByRole("button", { name: "Supprimer définitivement mon compte" }).click();
  await expect(page).toHaveURL(`${BASE}/connexion?compte=supprime`);
  await expect(page.getByRole("status")).toContainText("Votre compte a été supprimé.");

  // Le courriel de confirmation
  await expect
    .poll(async () => {
      const r = await fetch(
        `${MAILPIT}/search?query=${encodeURIComponent("to:suppression-fidele@test.local")}`,
      );
      const { messages } = (await r.json()) as { messages: Message[] };
      return messages.some(
        (m) => Date.parse(m.Created) >= depuis - 2000 && /supprimée/.test(m.Subject),
      );
    })
    .toBe(true);

  // Plus de session : « Moi » renvoie à la connexion
  await page.goto(`${BASE}/moi`);
  await expect(page).toHaveURL(/\/connexion/);
});
