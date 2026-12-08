import { describe, expect, it } from "vitest";
import { LIBELLES_ARIANE, etapeRetour, filAriane } from "../lib/admin/fil-ariane";
import fr from "../../../packages/i18n/messages/fr.json";

describe("fil d'Ariane de l'administration (lot R4)", () => {
  it("rien sur le tableau de bord ni hors de l'administration", () => {
    expect(filAriane("/admin")).toEqual([]);
    expect(filAriane("/admin/")).toEqual([]);
    expect(filAriane("/moi")).toEqual([]);
    expect(filAriane("/administration")).toEqual([]);
  });

  it("un écran du menu : le tableau de bord, puis l'écran courant", () => {
    expect(filAriane("/admin/fideles")).toEqual([
      { href: "/admin", cle: "gabarit.tableauDeBord", courante: false },
      { href: "/admin/fideles", cle: "gabarit.fideles", courante: true },
    ]);
    expect(etapeRetour(filAriane("/admin/fideles"))?.href).toBe("/admin");
  });

  it("un sous-écran : son parent entre les deux, et le retour y mène", () => {
    const etapes = filAriane("/admin/cultes/archives");
    expect(etapes.map((e) => e.href)).toEqual([
      "/admin",
      "/admin/cultes",
      "/admin/cultes/archives",
    ]);
    expect(etapeRetour(etapes)?.href).toBe("/admin/cultes");
  });

  it("une fiche (identifiant) : le fil s'arrête à « Fidèles », qui est aussi le retour", () => {
    const etapes = filAriane("/admin/fideles/0b000000-0000-4000-8000-000000000001");
    expect(etapes.map((e) => e.href)).toEqual(["/admin", "/admin/fideles"]);
    expect(etapes.every((e) => !e.courante)).toBe(true);
    expect(etapeRetour(etapes)?.href).toBe("/admin/fideles");
  });

  it("un écran inconnu : pas d'étape inventée", () => {
    expect(filAriane("/admin/inconnu").map((e) => e.href)).toEqual(["/admin"]);
  });

  it("chaque libellé existe dans les traductions", () => {
    for (const cle of Object.values(LIBELLES_ARIANE)) {
      const valeur = cle
        .split(".")
        .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], fr.admin);
      expect(typeof valeur, cle).toBe("string");
    }
  });
});
