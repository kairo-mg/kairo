import { describe, expect, it } from "vitest";
import {
  sensitiveNotesFilterSchema,
  sensitiveGrantSchema,
  sensitiveGrantIdSchema,
  sensitiveScopeSchema,
} from "./sensitive-access";
const valid = {
  membershipId: "ae000000-0000-4000-8000-000000000003",
  scope: "pastoral_notes",
  reason: " Accord fictif ",
};
describe("délégations sensibles", () => {
  it("valide et nettoie le motif", () =>
    expect(sensitiveGrantSchema.parse(valid).reason).toBe("Accord fictif"));
  it("accepte une expiration et les dons nominatifs", () =>
    expect(
      sensitiveGrantSchema.safeParse({
        ...valid,
        scope: "named_donations",
        expiresAt: "2026-12-31T12:00:00-05:00",
      }).success,
    ).toBe(true));
  it.each([
    { membershipId: "invalide" },
    { scope: "visits" },
    { reason: "  " },
    { reason: "ab" },
    { reason: "x".repeat(501) },
    { expiresAt: "2026-02-30" },
    { grantedBy: valid.membershipId },
  ])("refuse les données invalides", (bad) =>
    expect(sensitiveGrantSchema.safeParse({ ...valid, ...bad }).success).toBe(false),
  );
  it("borne le motif et les identifiants", () => {
    expect(sensitiveGrantSchema.safeParse({ ...valid, reason: "x".repeat(500) }).success).toBe(
      true,
    );
    expect(sensitiveGrantIdSchema.safeParse(valid.membershipId).success).toBe(true);
    expect(sensitiveGrantIdSchema.safeParse("autre").success).toBe(false);
    expect(sensitiveScopeSchema.safeParse("all").success).toBe(false);
  });
});

it("les filtres de notes bornent la recherche et valident la cible", () => {
  expect(sensitiveNotesFilterSchema.parse({ query: " Fictif " })).toEqual({ query: "Fictif" });
  expect(sensitiveNotesFilterSchema.safeParse({ query: "x".repeat(101) }).success).toBe(false);
  expect(sensitiveNotesFilterSchema.safeParse({ query: ["autre"] }).success).toBe(false);
  expect(sensitiveNotesFilterSchema.safeParse({ membershipId: "autre" }).success).toBe(false);
});
