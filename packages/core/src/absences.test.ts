import { describe, expect, it } from "vitest";
import { absenceNoticeSchema, absenceIdSchema } from "./absences";
const valid = {
  membershipId: "ae000000-0000-4000-8000-000000000009",
  startsOn: "2026-11-22",
  endsOn: "2026-11-29",
  kind: "travel",
};
describe("absence signalée", () => {
  it("accepte les deux types et une seule journée", () => {
    expect(absenceNoticeSchema.safeParse(valid).success).toBe(true);
    expect(
      absenceNoticeSchema.safeParse({ ...valid, kind: "absence", endsOn: valid.startsOn }).success,
    ).toBe(true);
  });
  it.each([
    { membershipId: "autre" },
    { startsOn: "2026-02-30" },
    { endsOn: "2026-11-21" },
    { kind: "pause" },
    { personId: valid.membershipId },
    { startsOn: "2026-11-22T00:00:00Z" },
  ])("refuse une déclaration invalide %j", (bad) =>
    expect(absenceNoticeSchema.safeParse({ ...valid, ...bad }).success).toBe(false),
  );
  it("valide les identifiants des annulations et des lectures", () => {
    expect(absenceIdSchema.safeParse("autre").success).toBe(false);
    expect(absenceIdSchema.safeParse(valid.membershipId).success).toBe(true);
  });
});
