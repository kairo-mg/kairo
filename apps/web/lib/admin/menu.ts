import { hasModule } from "@kairo/core";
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
  | "tableauDeBord"
  | "inscriptions"
  | "invitations"
  | "roles"
  | "structures"
  | "parametres"
  | "acces"
  | "demandes"
  | "fideles"
  | "qr"
  | "cultes"
  | "pointage"
  | "absenceAlerts"
  | "followUp"
  | "messages"
  | "direct"
  | "statuts"
  | "sensitiveAccess"
  | "sensitiveNotes"
  | "dons"
  | "exports"
  | "import"
  | "demarrage";
// count : le compteur à côté de l'élément (V07-10 : « À faire cette semaine » sur le tableau de bord), absent si 0
export type AdminMenuItem = { href: string; label: AdminMenuLabel; icon: IconName; count?: number };
export type AdminMenuGroup = { title?: "sectionAdministration"; items: AdminMenuItem[] };

export function adminMenu(church: {
  isSuperAdmin: boolean;
  isPrincipalPastor: boolean;
  // V03-11 : ses rôles dans l'église active (responsable de département, pasteur…)
  roles?: readonly string[];
  modules?: readonly string[];
  hasSensitiveNotes?: boolean;
  // V07-10 : le nombre d'actions « À faire cette semaine » (pasteur, super admin)
  aFaire?: number;
}): AdminMenuGroup[] {
  const principal: AdminMenuItem[] = [
    {
      href: "/admin",
      label: "tableauDeBord",
      icon: "grid",
      ...(church.aFaire && church.aFaire > 0 ? { count: church.aFaire } : {}),
    },
  ];
  const roles = church.roles ?? [];
  if (
    (church.isSuperAdmin || roles.includes("pastor")) &&
    (hasModule(church.modules ?? [], "presences") || hasModule(church.modules ?? [], "agenda"))
  ) {
    principal.push({ href: "/admin/cultes", label: "cultes", icon: "calendar" });
  }
  if (
    hasModule(church.modules ?? [], "presences") &&
    (church.isSuperAdmin || roles.some((role) => role === "welcome" || role === "pastor"))
  ) {
    principal.push({ href: "/admin/pointage", label: "pointage", icon: "check" });
  }
  // V03-08 : les fidèles, pour qui voit des fiches (la RLS montre à chacun son périmètre)
  if (
    church.isSuperAdmin ||
    ["pastor", "welcome", "tribe_leader", "dept_leader"].some((r) => roles.includes(r))
  ) {
    principal.push({ href: "/admin/fideles", label: "fideles", icon: "user" });
  }
  // V03-01 : le QR de l'entrée, pour qui l'affiche (accueil, pasteur, super admin)
  if (church.isSuperAdmin || ["pastor", "welcome"].some((r) => roles.includes(r))) {
    principal.push({ href: "/admin/qr", label: "qr", icon: "qr" });
    // Décision 36 : les demandes d'inscription du QR imprimé, que l'accueil valide
    principal.push({ href: "/admin/inscriptions", label: "inscriptions", icon: "door" });
  }
  // V03-11 : les demandes d'adhésion aux départements, pour qui en décide
  if (church.isSuperAdmin || roles.includes("dept_leader") || roles.includes("pastor")) {
    principal.push({ href: "/admin/demandes", label: "demandes", icon: "inbox" });
  }
  // V05-05 : les fidèles à suivre et les alertes d'absence, pour le pasteur et les responsables de tribu
  if (
    hasModule(church.modules ?? [], "pastoral_care") &&
    roles.some((role) => role === "pastor" || role === "tribe_leader")
  ) {
    principal.push({ href: "/admin/suivi", label: "followUp", icon: "heart" });
    principal.push({ href: "/admin/alertes", label: "absenceAlerts", icon: "bell" });
  }
  // V06-06 : les messages et annonces, pour qui peut écrire (pasteur, super admin, responsables de groupe)
  if (
    hasModule(church.modules ?? [], "announcements") &&
    (church.isSuperAdmin ||
      ["pastor", "tribe_leader", "dept_leader"].some((role) => roles.includes(role)))
  ) {
    principal.push({ href: "/admin/messages", label: "messages", icon: "megaphone" });
  }
  // V06-11 : lancer le direct et ses plateformes, pour l'équipe média, le pasteur et le super admin
  if (
    hasModule(church.modules ?? [], "live") &&
    (church.isSuperAdmin || ["media", "pastor"].some((role) => roles.includes(role)))
  ) {
    principal.push({ href: "/admin/direct", label: "direct", icon: "live" });
  }
  // V07-01 : les dons (catégories et modes ; la saisie arrive avec V07-04), pour le trésorier, le pasteur et le super admin
  if (
    hasModule(church.modules ?? [], "donations") &&
    (church.isSuperAdmin || ["treasurer", "pastor"].some((role) => roles.includes(role)))
  ) {
    principal.push({ href: "/admin/dons", label: "dons", icon: "coin" });
  }
  // V07-09 : les exports Excel (présences : pasteur, super admin ; dons : aussi le trésorier)
  const pasteurOuAdmin = church.isSuperAdmin || roles.includes("pastor");
  if (
    (hasModule(church.modules ?? [], "presences") && pasteurOuAdmin) ||
    (hasModule(church.modules ?? [], "donations") &&
      (pasteurOuAdmin || roles.includes("treasurer")))
  ) {
    principal.push({ href: "/admin/exports", label: "exports", icon: "download" });
  }
  if (church.hasSensitiveNotes)
    principal.push({ href: "/admin/notes-confidentielles", label: "sensitiveNotes", icon: "lock" });
  const groupes: AdminMenuGroup[] = [{ items: principal }];
  const administration: AdminMenuItem[] = [];
  if (church.isPrincipalPastor)
    administration.push({
      href: "/admin/acces-particuliers",
      label: "sensitiveAccess",
      icon: "eye",
    });
  if (church.isSuperAdmin) {
    // V07-11 : la liste du démarrage de l'église (du logo au premier culte pointé)
    administration.push({ href: "/admin/demarrage", label: "demarrage", icon: "award" });
    administration.push({ href: "/admin/invitations", label: "invitations", icon: "mail" });
    // V08-13 : la simulation de l'import des membres
    administration.push({ href: "/admin/import", label: "import", icon: "upload" });
  }
  // V05-08 : les statuts et le parcours vers membre, pour le pasteur et le super admin
  if (church.isSuperAdmin || roles.includes("pastor")) {
    administration.push({ href: "/admin/statuts", label: "statuts", icon: "flag" });
  }
  // V02-14 : les rôles, pour le super admin (rôles non sensibles, propositions) et le pasteur principal (tous)
  if (church.isSuperAdmin || church.isPrincipalPastor) {
    administration.push({ href: "/admin/roles", label: "roles", icon: "key" });
    // V03-10, V03-14 : les groupes et les paramètres de l'église (icônes de la planche)
    administration.push({ href: "/admin/structures", label: "structures", icon: "users" });
    administration.push({ href: "/admin/parametres", label: "parametres", icon: "sliders" });
    // V03-13 : les modules (le super admin les règle) et le tableau des permissions (icône de la planche)
    administration.push({ href: "/admin/acces", label: "acces", icon: "shield" });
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
