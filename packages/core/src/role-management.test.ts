import { describe, expect, it } from "vitest";
import {
  canRevokeRole,
  leaderNominationSchema,
  manageableRoles,
  principalTransferSchema,
  proposalDecisionSchema,
  roleGrantSchema,
} from "./role-management";

// V02-14 · Les règles de l'écran des rôles : les mêmes que la base (décision 21), qui reste la protection.
const SUPER_ADMIN = { isSuperAdmin: true, isPrincipalPastor: false };
const PRINCIPAL = { isSuperAdmin: false, isPrincipalPastor: true };
const NI_L_UN_NI_L_AUTRE = { isSuperAdmin: false, isPrincipalPastor: false };
const UUID = "ae000000-0000-4000-8000-000000000009";

describe("manageableRoles", () => {
  it("super admin : attribue les rôles non sensibles, PROPOSE seulement pasteur et trésorier", () => {
    expect(manageableRoles(SUPER_ADMIN)).toEqual({
      grant: ["super_admin", "media", "welcome"],
      propose: ["pastor", "treasurer"],
    });
  });

  it("pasteur principal : attribue tout, sans proposition", () => {
    expect(manageableRoles(PRINCIPAL)).toEqual({
      grant: ["pastor", "treasurer", "super_admin", "media", "welcome"],
      propose: [],
    });
  });

  it("pasteur principal ET super admin : il attribue directement, il ne se propose rien", () => {
    expect(manageableRoles({ isSuperAdmin: true, isPrincipalPastor: true }).propose).toEqual([]);
  });

  it("ni l'un ni l'autre (accueil, adjoint…) : rien", () => {
    expect(manageableRoles(NI_L_UN_NI_L_AUTRE)).toEqual({ grant: [], propose: [] });
  });
});

describe("canRevokeRole", () => {
  const role = (r: "treasurer" | "media" | "pastor", extra = {}) => ({
    role: r,
    isLead: false,
    ownedBySelf: false,
    ...extra,
  });

  it("un rôle sensible : le pasteur principal seulement", () => {
    expect(canRevokeRole(role("treasurer"), PRINCIPAL)).toBe(true);
    expect(canRevokeRole(role("treasurer"), SUPER_ADMIN)).toBe(false);
  });

  it("un rôle non sensible : le super admin ou le pasteur principal", () => {
    expect(canRevokeRole(role("media"), SUPER_ADMIN)).toBe(true);
    expect(canRevokeRole(role("media"), PRINCIPAL)).toBe(true);
    expect(canRevokeRole(role("media"), NI_L_UN_NI_L_AUTRE)).toBe(false);
  });

  it("jamais son propre rôle ; jamais le pasteur principal (il se transfère)", () => {
    expect(canRevokeRole(role("media", { ownedBySelf: true }), PRINCIPAL)).toBe(false);
    expect(canRevokeRole(role("pastor", { isLead: true }), PRINCIPAL)).toBe(false);
  });
});

describe("schémas des formulaires", () => {
  it("attribuer : une appartenance et un rôle valable pour toute l'église", () => {
    expect(roleGrantSchema.safeParse({ membershipId: UUID, role: "media" }).success).toBe(true);
    expect(roleGrantSchema.safeParse({ membershipId: UUID, role: "tribe_leader" }).success).toBe(
      false,
    );
    expect(roleGrantSchema.safeParse({ membershipId: UUID, role: "member" }).success).toBe(false);
    expect(roleGrantSchema.safeParse({ membershipId: "x", role: "media" }).success).toBe(false);
  });

  it("décider : confirmer ou refuser, rien d'autre", () => {
    expect(
      proposalDecisionSchema.safeParse({ proposalId: UUID, decision: "confirmer" }).success,
    ).toBe(true);
    expect(proposalDecisionSchema.safeParse({ proposalId: UUID, decision: "oui" }).success).toBe(
      false,
    );
  });

  it("transférer : la case de confirmation doit être cochée", () => {
    expect(
      principalTransferSchema.safeParse({ membershipId: UUID, confirmation: "oui" }).success,
    ).toBe(true);
    expect(
      principalTransferSchema.safeParse({ membershipId: UUID, confirmation: null }).success,
    ).toBe(false);
  });
});

describe("leaderNominationSchema (V03-10)", () => {
  const TRIBU = "d1000000-0000-4000-8000-000000000001";
  it("une tribu : responsable de tribu ; un département : responsable de département", () => {
    expect(leaderNominationSchema.parse({ membershipId: UUID, groupe: `tribe:${TRIBU}` })).toEqual({
      membershipId: UUID,
      type: "tribe",
      groupId: TRIBU,
      role: "tribe_leader",
    });
    expect(
      leaderNominationSchema.parse({ membershipId: UUID, groupe: `department:${TRIBU}` }).role,
    ).toBe("dept_leader");
  });
  it.each(["club:" + UUID, "tribe:pas-un-identifiant", "tribe", ""])(
    "« %s » : refusé",
    (groupe) => {
      expect(leaderNominationSchema.safeParse({ membershipId: UUID, groupe }).success).toBe(false);
    },
  );
});
