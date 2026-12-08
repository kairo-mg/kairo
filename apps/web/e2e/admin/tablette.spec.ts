import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// Lot P6b · P6-06 · La revue tablette de l'administration (règle 15 : ordinateur et tablette), de 768 à 1 024 px : sur
// chaque écran, aucun défilement horizontal de la page, et toute cible tactile (lien, bouton, liste, champ) d'au moins
// 44 px de haut. Deux comptes pour voir tous les écrans : le pasteur principal (notes, suivi, alertes, accès
// particuliers) et le super admin (invitations, rôles, paramètres, import).
const BASE = "http://vdh.localhost:3000";
const LARGEURS = [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
];
const PASTEUR = [
  "/admin",
  "/admin/fideles",
  "/admin/fideles/ae000000-0000-4000-8000-000000000009",
  "/admin/pointage",
  "/admin/cultes",
  "/admin/suivi",
  "/admin/alertes",
  "/admin/notes-confidentielles",
  "/admin/acces-particuliers",
  "/admin/statuts",
  "/admin/demandes",
  "/admin/appareils",
  "/admin/avis",
];
const SUPER_ADMIN = [
  "/admin/acces",
  "/admin/direct",
  "/admin/dons",
  "/admin/exports",
  "/admin/import",
  "/admin/invitations",
  "/admin/messages",
  "/admin/parametres",
  "/admin/qr",
  "/admin/roles",
  "/admin/structures",
];

async function verifier(page: Page, chemins: string[]) {
  for (const taille of LARGEURS) {
    await page.setViewportSize(taille);
    for (const chemin of chemins) {
      const reponse = await page.goto(`${BASE}${chemin}`);
      const ou = `${chemin} à ${taille.width} px`;
      expect(reponse?.status(), ou).toBe(200);
      await expect(page.locator("[data-chargement]"), ou).toHaveCount(0);
      const mesure = await page.evaluate(() => {
        const racine = document.documentElement;
        const petites = [
          ...document.querySelectorAll(
            "main a[href], main button, main select, main input:not([type=hidden]):not([type=checkbox]):not([type=radio]), nav a[href], nav button",
          ),
        ]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.height < 44;
          })
          .map(
            (e) => `${e.tagName.toLowerCase()} « ${(e.textContent ?? "").trim().slice(0, 40)} »`,
          );
        // La page ET la zone de contenu, qui défile seule dans le gabarit de l'administration
        const zones = [racine, ...document.querySelectorAll("main")];
        const debord = Math.max(...zones.map((z) => z.scrollWidth - z.clientWidth));
        return { debord, petites };
      });
      expect(mesure.debord, `${ou} : défilement horizontal`).toBeLessThanOrEqual(0);
      expect(mesure.petites, `${ou} : cibles de moins de 44 px`).toEqual([]);
    }
  }
}

test("pasteur principal : aucun débordement, cibles de 44 px, de 768 à 1 024 px", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "tablette", "la revue tablette");
  test.setTimeout(120_000);
  await seConnecterAdmin(page, "pasteur@test.local");
  await verifier(page, PASTEUR);
});

test("super admin : aucun débordement, cibles de 44 px, de 768 à 1 024 px", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "tablette", "la revue tablette");
  test.setTimeout(120_000);
  await seConnecterAdmin(page, "superadmin@test.local");
  await verifier(page, SUPER_ADMIN);
});
