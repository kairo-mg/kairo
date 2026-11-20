import type { IconName } from "@kairo/ui/components/icon";

// V02-12 · Le menu de l'administration : ce que le gabarit affiche, selon l'église active.
//
// AFFICHER n'est PAS autoriser (règle 2) : cacher « Invitations » à l'accueil est un confort ; ce qui l'empêche
// d'inviter, c'est la base (create_invitation exige le super admin, avec aal2). Un lien tapé à la main mène donc à un
// écran qui ne montre rien de plus que ce que la RLS permet.
//
// Seuls les écrans qui EXISTENT ont un élément (pas de lien vers une page introuvable). Les suivants de la planche
// (Fidèles, Présences, Suivi pastoral…) s'ajoutent ici avec leur tâche ; un module optionnel y sera vérifié par
// hasModule (règle 11), en plus du serveur et de la RLS.

// Les libellés sont des clés de admin.gabarit dans fr.json (règle 14)
export type AdminMenuLabel =
  "tableauDeBord" | "invitations" | "roles" | "structures" | "parametres";
export type AdminMenuItem = { href: string; label: AdminMenuLabel; icon: IconName };
export type AdminMenuGroup = { title?: "sectionAdministration"; items: AdminMenuItem[] };

export function adminMenu(church: {
  isSuperAdmin: boolean;
  isPrincipalPastor: boolean;
}): AdminMenuGroup[] {
  const groupes: AdminMenuGroup[] = [
    { items: [{ href: "/admin", label: "tableauDeBord", icon: "grid" }] },
  ];
  const administration: AdminMenuItem[] = [];
  if (church.isSuperAdmin) {
    administration.push({ href: "/admin/invitations", label: "invitations", icon: "user" });
  }
  // V02-14 : les rôles, pour le super admin (rôles non sensibles, propositions) et le pasteur principal (tous)
  if (church.isSuperAdmin || church.isPrincipalPastor) {
    administration.push({ href: "/admin/roles", label: "roles", icon: "shield" });
    // V03-10, V03-14 : les groupes et les paramètres de l'église (icônes de la planche)
    administration.push({ href: "/admin/structures", label: "structures", icon: "users" });
    administration.push({ href: "/admin/parametres", label: "parametres", icon: "sliders" });
  }
  if (administration.length > 0) {
    groupes.push({ title: "sectionAdministration", items: administration });
  }
  return groupes;
}

// L'élément actif : la page elle-même, ou une page en dessous (/admin/invitations/… pour « Invitations »).
// « /admin » n'est actif que sur lui-même : sinon le tableau de bord serait actif partout.
export function isActiveItem(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  return href !== "/admin" && pathname.startsWith(`${href}/`);
}

// Les initiales de la barre du haut (« Pierre Paul » → « PP »), par caractère et non par octet (« Élise » → « É »)
export function initials(firstName: string, lastName: string): string {
  const premiere = (texte: string) => Array.from(texte.trim())[0] ?? "";
  return `${premiere(firstName)}${premiere(lastName)}`.toLocaleUpperCase("fr-CA");
}

// La préférence « garder le menu ouvert » : un cookie d'affichage, lisible par le navigateur, sans rien de sensible
export const RAIL_COOKIE = "kairo-menu-admin";
export const RAIL_COOKIE_PATH = "/admin";
