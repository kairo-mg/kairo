import { describe, expect, it } from "vitest";
import {
  pastoralVisitAddendumSchema,
  pastoralVisitSchema,
  pastoralVisitRowSchema,
} from "./pastoral-visits";
const valid = {
  membershipId: "ae000000-0000-4000-8000-000000000009",
  kind: "call",
  happenedOn: "2026-11-22",
  summary: " Appel fictif ",
};
describe("journal pastoral", () => {
  it("valide un appel et prépare une suite facultative", () =>
    expect(pastoralVisitSchema.parse(valid)).toMatchObject({
      summary: "Appel fictif",
      followUp: "",
    }));
  it.each([
    { kind: "other" },
    { membershipId: "invalid" },
    { happenedOn: "2026-02-30" },
    { summary: " " },
    { summary: "x".repeat(5001) },
    { followUp: "x".repeat(2001) },
    { authorPersonId: valid.membershipId },
  ])("refuse une entrée invalide", (change) =>
    expect(pastoralVisitSchema.safeParse({ ...valid, ...change }).success).toBe(false),
  );
  it("accepte les limites et les visites", () =>
    expect(
      pastoralVisitSchema.safeParse({
        ...valid,
        kind: "visit",
        summary: "x".repeat(5000),
        followUp: "x".repeat(2000),
      }).success,
    ).toBe(true));
  it("valide la projection sans coordonnées", () => {
    const row = {
      id: valid.membershipId,
      kind: "visit",
      happened_on: valid.happenedOn,
      summary: "Fictif",
      follow_up: "",
      author_person_id: valid.membershipId,
    };
    expect(pastoralVisitRowSchema.safeParse(row).success).toBe(true);
    expect(pastoralVisitRowSchema.safeParse({ ...row, birth_date: "2000-01-01" }).success).toBe(
      false,
    );
  });
});

describe("pastoralVisitAddendumSchema (lot H2)", () => {
  it("une précision : du texte, 2 000 caractères au plus", () => {
    const visitId = "11111111-1111-4111-8111-111111111111";
    expect(pastoralVisitAddendumSchema.safeParse({ visitId, body: " Précision. " }).success).toBe(
      true,
    );
    expect(pastoralVisitAddendumSchema.safeParse({ visitId, body: "   " }).success).toBe(false);
    expect(pastoralVisitAddendumSchema.safeParse({ visitId, body: "x".repeat(2001) }).success).toBe(
      false,
    );
  });
});
