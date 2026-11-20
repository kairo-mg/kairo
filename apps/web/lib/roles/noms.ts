import type { AppRole } from "@kairo/core";

// La clé de traduction du nom d'un rôle (admin.roles.nomsRoles.*) : les clés de fr.json sont en camelCase, les rôles de
// la base en snake_case. Une table EXPLICITE : un nouveau rôle de la base fait échouer le typage ici, pas l'écran.
export const CLE_DU_NOM_DE_ROLE = {
  pastor: "pastor",
  treasurer: "treasurer",
  super_admin: "superAdmin",
  media: "media",
  welcome: "welcome",
  tribe_leader: "tribeLeader",
  dept_leader: "deptLeader",
  member: "member",
} as const satisfies Record<AppRole, string>;
