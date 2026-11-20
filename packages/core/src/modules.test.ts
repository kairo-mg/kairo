import { describe, expect, it } from "vitest";
import { MODULE_DEPENDENCIES, MODULE_KEYS, hasModule, moduleToggleSchema } from "./modules";
import { PERMISSION_MATRIX, PERMISSION_ROLES } from "./permissions";

// V03-13 · Le registre des modules (la même liste que public.module_keys(), vérifiée aussi par modules.test.sql) et le
// tableau des permissions (une case par rôle, sur chaque ligne).
describe("modules", () => {
  it("la liste, dans l'ordre de la base", () => {
    expect(MODULE_KEYS).toEqual([
      "presences",
      "pastoral_care",
      "donations",
      "live",
      "announcements",
      "agenda",
      "birthdays",
      "streak",
    ]);
  });
  it("hasModule : actif seulement s'il est dans la liste lue dans la base (fermé par défaut)", () => {
    expect(hasModule(["donations", "agenda"], "donations")).toBe(true);
    expect(hasModule(["donations"], "agenda")).toBe(false);
    expect(hasModule([], "presences")).toBe(false);
    expect(hasModule(new Set(["live"]), "live")).toBe(true);
  });
  it("le formulaire : un module connu, « oui » ou « non »", () => {
    expect(moduleToggleSchema.parse({ key: "donations", enabled: "non" })).toEqual({
      key: "donations",
      enabled: false,
    });
    expect(moduleToggleSchema.safeParse({ key: "boutique", enabled: "oui" }).success).toBe(false);
    expect(moduleToggleSchema.safeParse({ key: "live", enabled: "true" }).success).toBe(false);
  });
  it("la série de présences demande les présences (comme la base)", () => {
    expect(MODULE_DEPENDENCIES).toEqual({ streak: "presences" });
  });
});

describe("tableau des permissions", () => {
  it("chaque ligne a une case par rôle", () => {
    for (const groupe of PERMISSION_MATRIX)
      for (const ligne of groupe.lignes) expect(ligne.cases).toHaveLength(PERMISSION_ROLES.length);
  });
  it("décision 21 : notes et dons nominatifs jamais ouverts à l'accueil, au média, au responsable de département", () => {
    const ligne = (cle: string) =>
      PERMISSION_MATRIX.flatMap(
        (g) => g.lignes as readonly { cle: string; cases: readonly { acces: string }[] }[],
      ).find((l) => l.cle === cle)!;
    for (const cle of ["lireNotes", "voirDonsNominatifs"]) {
      for (const role of ["dept_leader", "welcome", "media"] as const) {
        expect(ligne(cle).cases[PERMISSION_ROLES.indexOf(role)]!.acces).toBe("verrou");
      }
    }
  });
});
