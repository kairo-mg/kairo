import { z } from "zod";
import { isSensitiveRole, type AppRole } from "./schemas/roles";

// V02-14 · Qui peut faire quoi sur les rôles d'une église, pour l'ÉCRAN (décision 21). La base applique les MÊMES règles
// (migration role_management) et reste la seule protection : ceci ne fait que proposer les bons boutons.
//   - rôles sensibles (pastor, treasurer, tribe_leader) : le pasteur principal attribue et retire ; le super admin
//     propose seulement ;
//   - autres rôles : le super admin ou le pasteur principal ;
//   - jamais à soi-même ; le rôle de pasteur principal (is_lead) se transfère, il ne se retire pas.
// Au pilote, l'écran ne propose que les rôles valables pour toute l'église : responsable de tribu et de département
// demandent une tribu ou un département, qui arrivent en 0.3.0.

export const CHURCH_WIDE_ROLES = [
  "pastor",
  "treasurer",
  "super_admin",
  "media",
  "welcome",
] as const satisfies readonly AppRole[];
export type ChurchWideRole = (typeof CHURCH_WIDE_ROLES)[number];

export type RoleAuthority = { isSuperAdmin: boolean; isPrincipalPastor: boolean };

// Les rôles que cette personne peut attribuer directement, et ceux qu'elle peut seulement proposer
export function manageableRoles(authority: RoleAuthority): {
  grant: ChurchWideRole[];
  propose: ChurchWideRole[];
} {
  const grant = CHURCH_WIDE_ROLES.filter((role) =>
    isSensitiveRole(role)
      ? authority.isPrincipalPastor
      : authority.isSuperAdmin || authority.isPrincipalPastor,
  );
  const propose =
    authority.isSuperAdmin && !authority.isPrincipalPastor
      ? CHURCH_WIDE_ROLES.filter((role) => isSensitiveRole(role))
      : [];
  return { grant, propose };
}

// Ce rôle peut-il être retiré par cette personne ? (la base revérifie)
export function canRevokeRole(
  role: { role: AppRole; isLead: boolean; ownedBySelf: boolean },
  authority: RoleAuthority,
): boolean {
  if (role.ownedBySelf || role.isLead) return false;
  return isSensitiveRole(role.role)
    ? authority.isPrincipalPastor
    : authority.isSuperAdmin || authority.isPrincipalPastor;
}

// Ce que les formulaires envoient (validé côté serveur, règle 4)
export const roleGrantSchema = z.object({
  membershipId: z.uuid(),
  role: z.enum(CHURCH_WIDE_ROLES),
});
export const roleIdSchema = z.uuid();
export const proposalDecisionSchema = z.object({
  proposalId: z.uuid(),
  decision: z.enum(["confirmer", "refuser"]),
});
// Le transfert du rôle de pasteur principal se confirme par une case cochée : il ne se fait pas par mégarde
export const principalTransferSchema = z.object({
  membershipId: z.uuid(),
  confirmation: z.literal("oui"),
});

// V03-10 · Nommer un responsable de tribu ou de département : la personne, et le groupe (« tribe:<id> » ou
// « department:<id> », une seule liste dans le formulaire). Le rôle en découle : tribe_leader ou dept_leader.
export const leaderNominationSchema = z
  .object({
    membershipId: z.uuid(),
    groupe: z.string().regex(/^(tribe|department):[0-9a-f-]{36}$/),
  })
  .transform(({ membershipId, groupe }) => {
    const [type, groupId] = groupe.split(":") as ["tribe" | "department", string];
    return {
      membershipId,
      type,
      groupId,
      role: type === "tribe" ? ("tribe_leader" as const) : ("dept_leader" as const),
    };
  })
  .refine((n) => z.uuid().safeParse(n.groupId).success);
