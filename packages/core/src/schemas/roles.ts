import { Constants } from "@kairo/db";
import { z } from "zod";

// Les statuts d'une appartenance et les rôles, repris TELS QUELS de la base (V02-02).
// Source unique : les énumérations SQL membership_status et app_role (migration persons_memberships_roles), copiées
// dans les types générés par « pnpm db:types ». La CI vérifie que ces types sont à jour : le code ne peut donc pas
// connaître une valeur que la base ignore, ni l'inverse.
export const MEMBERSHIP_STATUSES = Constants.public.Enums.membership_status;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];
export const membershipStatusSchema = z.enum(MEMBERSHIP_STATUSES);

export const APP_ROLES = Constants.public.Enums.app_role;
export type AppRole = (typeof APP_ROLES)[number];
export const appRoleSchema = z.enum(APP_ROLES);

// Décision 21 : les rôles qui ouvrent des données sensibles (notes pastorales, dons nominatifs). Seul le pasteur
// principal les attribue ou les retire (V02-14) ; un super admin ne peut ni se les donner, ni les donner.
// Le statut de pasteur PRINCIPAL (member_roles.is_lead) est sensible lui aussi : ce n'est pas un rôle, c'est un
// drapeau sur le rôle pastor.
export const SENSITIVE_ROLES = [
  "pastor",
  "treasurer",
  "tribe_leader",
] as const satisfies readonly AppRole[];

export function isSensitiveRole(role: AppRole): boolean {
  return (SENSITIVE_ROLES as readonly AppRole[]).includes(role);
}
