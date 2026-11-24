import { describe, expect, it } from "vitest";
import {
  FOLLOW_UP_STATES,
  followUpFilterSchema,
  membershipRequirementsSchema,
  membershipStepSchema,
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
