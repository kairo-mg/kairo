import { describe, expect, it } from "vitest";
import { activeChurchChoiceSchema, chooseActiveChurch } from "./active-church";

// V02-13 · Le choix de l'église active : retenu seulement s'il désigne une église administrée par la personne.
const MONTREAL = { id: "0c000000-0000-4000-8000-000000000003", name: "Montréal" };
const SAINT_HYACINTHE = { id: "0c000000-0000-4000-8000-000000000001", name: "Saint-Hyacinthe" };
const EGLISES = [MONTREAL, SAINT_HYACINTHE];

describe("chooseActiveChurch", () => {
  it("le choix désigne une église administrée : elle est active", () => {
    expect(chooseActiveChurch(EGLISES, SAINT_HYACINTHE.id)).toBe(SAINT_HYACINTHE);
  });

  it("pas de choix : la première de la liste", () => {
    expect(chooseActiveChurch(EGLISES, undefined)).toBe(MONTREAL);
    expect(chooseActiveChurch(EGLISES, null)).toBe(MONTREAL);
  });

  it("une église que la personne N'administre PAS (cookie trafiqué, rôle retiré) : ignorée", () => {
    expect(chooseActiveChurch(EGLISES, "0c000000-0000-4000-8000-000000000002")).toBe(MONTREAL);
  });

  it("une valeur qui n'est pas un identifiant : ignorée", () => {
    expect(chooseActiveChurch(EGLISES, "' or 1=1 --")).toBe(MONTREAL);
    expect(chooseActiveChurch(EGLISES, "")).toBe(MONTREAL);
  });

  it("aucune église administrée : aucune église active", () => {
    expect(chooseActiveChurch([], SAINT_HYACINTHE.id)).toBeNull();
  });
});

describe("activeChurchChoiceSchema", () => {
  it("un identifiant d'église seulement", () => {
    expect(activeChurchChoiceSchema.safeParse(MONTREAL.id).success).toBe(true);
    expect(activeChurchChoiceSchema.safeParse("montreal").success).toBe(false);
  });
});
