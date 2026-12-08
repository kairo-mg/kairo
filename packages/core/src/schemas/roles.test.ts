import { describe, expect, it } from "vitest";
import {
  APP_ROLES,
  MEMBERSHIP_STATUSES,
  SENSITIVE_ROLES,
  appRoleSchema,
  isSensitiveRole,
  membershipStatusSchema,
} from "./roles";

// Les listes viennent de la base (types générés). Ces tests les écrivent EN CLAIR : changer une énumération doit
// être un choix visible dans une revue, jamais un effet de bord d'une régénération des types.
describe("énumérations de la base (V02-02)", () => {
  it("les 7 statuts du cahier, dans cet ordre", () => {
    expect(MEMBERSHIP_STATUSES).toEqual([
      "visitor",
      "newcomer",
      "assembly",
      "member",
      "child",
      "transferred",
      "left",
    ]);
  });

  it("les 8 rôles du cahier, dans cet ordre", () => {
    expect(APP_ROLES).toEqual([
      "super_admin",
      "pastor",
      "treasurer",
      "tribe_leader",
      "dept_leader",
      "media",
      "welcome",
      "member",
    ]);
  });

  it.each([
    ["un rôle inconnu", appRoleSchema, "admin"],
    ["un rôle en majuscules", appRoleSchema, "PASTOR"],
    ["un statut en français", membershipStatusSchema, "membre"],
    ["une valeur vide", membershipStatusSchema, ""],
  ])("refuse %s", (_cas, schema, valeur) => {
    expect(schema.safeParse(valeur).success).toBe(false);
  });
});

describe("rôles sensibles (décision 21)", () => {
  it("pasteur, trésorier et responsable de tribu", () => {
    expect(SENSITIVE_ROLES).toEqual(["pastor", "treasurer", "tribe_leader"]);
  });

  it.each(["pastor", "treasurer", "tribe_leader"] as const)("%s est sensible", (role) => {
    expect(isSensitiveRole(role)).toBe(true);
  });

  it.each(["super_admin", "dept_leader", "media", "welcome", "member"] as const)(
    "%s n'est pas sensible (le super admin non plus : il ne lit ni notes ni dons)",
    (role) => {
      expect(isSensitiveRole(role)).toBe(false);
    },
  );
});
