import { describe, expect, it } from "vitest";
import {
  adresseInterne,
  estAdresseInterne,
  identifiantConnexionSchema,
  motDePasseProvisoire,
  telephoneLisible,
} from "./compte-telephone";

// Décision 35 · Les comptes créés avec un téléphone seulement
describe("adresse interne", () => {
  it("est dans le domaine réservé .invalid, unique, et reconnue", () => {
    const a = adresseInterne();
    expect(a).toMatch(/^[0-9a-f-]{36}@sans-courriel\.invalid$/);
    expect(adresseInterne()).not.toBe(a);
    expect(estAdresseInterne(a)).toBe(true);
    expect(estAdresseInterne(a.toUpperCase())).toBe(true);
  });

  it("une vraie adresse, ou rien, n'en est pas une", () => {
    expect(estAdresseInterne("grace@exemple.test")).toBe(false);
    expect(estAdresseInterne("x@sans-courriel.invalid.exemple.test")).toBe(false);
    expect(estAdresseInterne(null)).toBe(false);
    expect(estAdresseInterne(undefined)).toBe(false);
  });
});

describe("motDePasseProvisoire", () => {
  it("est long, aléatoire, et jamais le même", () => {
    const a = motDePasseProvisoire();
    expect(a.length).toBeGreaterThanOrEqual(48);
    expect(motDePasseProvisoire()).not.toBe(a);
  });
});

describe("identifiantConnexionSchema", () => {
  it("reconnaît un courriel (mis en minuscules)", () => {
    expect(identifiantConnexionSchema.parse(" Grace.K@Exemple.Test ")).toEqual({
      type: "courriel",
      valeur: "grace.k@exemple.test",
    });
  });

  it("reconnaît un numéro de téléphone, quel que soit son format", () => {
    for (const saisie of ["(450) 555-0142", "+1 450 555 0142", "450.555.0142", "07 07 12 34 56"])
      expect(identifiantConnexionSchema.parse(saisie).type).toBe("telephone");
  });

  it("refuse le reste", () => {
    for (const saisie of ["", "grace@", "123", "bonjour", "45a 555 0142"])
      expect(identifiantConnexionSchema.safeParse(saisie).success).toBe(false);
  });
});

describe("telephoneLisible", () => {
  it("écrit un numéro nord-américain par groupes, les autres avec leur indicatif", () => {
    expect(telephoneLisible("14505550142")).toBe("+1 450 555 0142");
    expect(telephoneLisible("2250707123456")).toBe("+2250707123456");
    expect(telephoneLisible(null)).toBe("");
  });
});
