import { describe, expect, it } from "vitest";
import {
  FOLLOW_UP_STATES,
  followUpFilterSchema,
  loi25DeletionSchema,
  membershipRequirementsSchema,
  membershipStepSchema,
  noteLegalHoldSchema,
} from "./follow-up";

describe("filtre des fidèles à suivre (V05-05)", () => {
  it.each(FOLLOW_UP_STATES)("%s : accepté", (etat) => {
    expect(followUpFilterSchema.parse(etat)).toBe(etat);
  });
  it.each([undefined, "", "closed", "to_call'; drop table", ["to_call"]])(
    "%j : « tous »",
    (valeur) => {
      expect(followUpFilterSchema.parse(valeur)).toBeUndefined();
    },
  );
});

describe("parcours vers membre (V05-08, V05-09)", () => {
  it("étapes exigées : connues, sans doublon", () => {
    expect(membershipRequirementsSchema.parse(["tribe", "baptism", "tribe"])).toEqual([
      "tribe",
      "baptism",
    ]);
    expect(membershipRequirementsSchema.parse([])).toEqual([]);
  });
  it("une étape inconnue est refusée", () => {
    expect(membershipRequirementsSchema.safeParse(["diplome"]).success).toBe(false);
  });
  it("noter une étape : la tribu ne se coche pas", () => {
    const base = { membershipId: "ae000000-0000-4000-8000-000000000009", franchie: "oui" };
    expect(membershipStepSchema.parse({ ...base, etape: "baptism" }).franchie).toBe(true);
    expect(
      membershipStepSchema.parse({ ...base, etape: "baptism", franchie: "non" }).franchie,
    ).toBe(false);
    expect(membershipStepSchema.safeParse({ ...base, etape: "tribe" }).success).toBe(false);
    expect(
      membershipStepSchema.safeParse({ ...base, etape: "baptism", membershipId: "x" }).success,
    ).toBe(false);
  });
});

describe("suppression Loi 25 (V05-11)", () => {
  const base = {
    membershipId: "ae000000-0000-4000-8000-000000000001",
    demandeEcrite: "oui",
    confirmation: " Fidèle Connexion ",
  };
  it("demande écrite cochée et nom tapé : accepté", () => {
    expect(loi25DeletionSchema.parse(base).confirmation).toBe("Fidèle Connexion");
  });
  it.each([
    ["sans la demande écrite", { demandeEcrite: "" }],
    ["sans confirmation", { confirmation: " " }],
    ["un identifiant mal formé", { membershipId: "x" }],
  ])("%s : refusé", (_cas, modif) => {
    expect(loi25DeletionSchema.safeParse({ ...base, ...modif }).success).toBe(false);
  });
  it("garder une note : un identifiant et un booléen", () => {
    expect(
      noteLegalHoldSchema.safeParse({
        noteId: "a9000001-0000-4000-8000-000000000002",
        garder: true,
      }).success,
    ).toBe(true);
    expect(noteLegalHoldSchema.safeParse({ noteId: "x", garder: true }).success).toBe(false);
  });
});
