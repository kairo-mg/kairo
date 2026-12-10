// Lot R4 · Le fil d'Ariane de l'administration (« Tableau de bord › Fidèles › Marie Tremblay ») et la flèche retour du
// téléphone (« ‹ Fidèles »), calculés à partir de l'adresse seule.
// Chaque écran connu a son libellé (clé de traduction sous « admin. ») ; un segment inconnu (l'identifiant d'une fiche,
// /admin/fideles/<id>) n'a pas d'étape : son titre est déjà le <h1> de la page, et le fil s'arrête à son parent.

export const LIBELLES_ARIANE = {
  "/admin": "gabarit.tableauDeBord",
  "/admin/cultes": "gabarit.cultes",
  "/admin/cultes/archives": "services.archives.titre",
  "/admin/pointage": "gabarit.pointage",
  "/admin/pointage/borne": "filAriane.borne",
  "/admin/fideles": "gabarit.fideles",
  "/admin/fideles/ajouter": "filAriane.ajouter",
  "/admin/fideles/inviter": "filAriane.inviter",
  "/admin/qr": "gabarit.qr",
  "/admin/inscriptions": "gabarit.inscriptions",
  "/admin/demandes": "gabarit.demandes",
  "/admin/suivi": "gabarit.followUp",
  "/admin/alertes": "gabarit.absenceAlerts",
  "/admin/messages": "gabarit.messages",
  "/admin/direct": "gabarit.direct",
  "/admin/dons": "gabarit.dons",
  "/admin/exports": "gabarit.exports",
  "/admin/notes-confidentielles": "gabarit.sensitiveNotes",
  "/admin/acces-particuliers": "gabarit.sensitiveAccess",
  "/admin/demarrage": "gabarit.demarrage",
  "/admin/invitations": "gabarit.invitations",
  "/admin/import": "gabarit.import",
  "/admin/statuts": "gabarit.statuts",
  "/admin/roles": "gabarit.roles",
  "/admin/structures": "gabarit.structures",
  "/admin/structures/archives": "structures.archives.titre",
  "/admin/parametres": "gabarit.parametres",
  "/admin/acces": "gabarit.acces",
  "/admin/avis": "gabarit.avis",
  "/admin/appareils": "gabarit.appareils",
  "/admin/compte": "compte.titre",
  "/admin/notifications": "filAriane.notifications",
} as const;

// La clé de traduction d'une étape (vérifiée par TypeScript contre fr.json, via next-intl)
export type CleAriane = (typeof LIBELLES_ARIANE)[keyof typeof LIBELLES_ARIANE];
export type EtapeAriane = { href: string; cle: CleAriane; courante: boolean };

// Les étapes, du tableau de bord à l'écran courant. Vide sur le tableau de bord lui-même (rien à remonter) et hors de
// l'administration.
export function filAriane(chemin: string): EtapeAriane[] {
  const propre = chemin.replace(/\/+$/, "") || "/";
  if (propre === "/admin" || !propre.startsWith("/admin/")) return [];
  const segments = propre.split("/").filter(Boolean);
  const etapes: EtapeAriane[] = [];
  for (let i = 1; i <= segments.length; i++) {
    const href = `/${segments.slice(0, i).join("/")}`;
    const cle = (LIBELLES_ARIANE as Readonly<Record<string, CleAriane>>)[href];
    if (cle === undefined) break;
    etapes.push({ href, cle, courante: href === propre });
  }
  return etapes;
}

// Où mène la flèche retour : l'étape juste avant l'écran courant (ou la dernière connue, pour une fiche)
export function etapeRetour(etapes: EtapeAriane[]): EtapeAriane | null {
  const precedentes = etapes.filter((e) => !e.courante);
  return precedentes.at(-1) ?? null;
}
