import type { SessionUser } from "@kairo/core";
import { cache } from "react";
import { administrationVerrouillee } from "./verrou";
import { getAdminContext, getSessionUser, type AdminChurch, type CurrentPerson } from "../auth";
import { journaliser } from "../journal";

// L'accès à l'administration, décidé à UN SEUL endroit : le gabarit (layout de /admin) et la page de connexion posent
// la même question. Sans cela, la connexion pouvait dire « connecté » pendant que le gabarit renvoyait à la connexion :
// une boucle sans fin, sans message (vu en préproduction, 18 novembre 2026).
//
// Dans l'ordre :
//   session      : personne n'est connecté, ou cet appareil a été déconnecté à distance (V02-16) ;
//   aucune_eglise : connecté, sans rôle d'administration dans cette communauté ;
//   aal1         : mot de passe seulement, le code de la double authentification manque (V02-11) ;
//   eglise_active : un rôle existe, mais l'église active ne se lit pas ;
//   fiche        : la fiche de la personne dans cette communauté ne se lit pas.
// Les deux dernières ne devraient JAMAIS arriver : elles sont journalisées, et la connexion affiche une erreur
// technique au lieu de « connecté ».
// Lot P6 · P6-02 : tout vient d'UN appel (admin_context, lib/auth.ts), au lieu de trois étapes. Une erreur de cet appel
// donne « session » (on se reconnecte), jamais « autorisé ».
// Rappel (règle 2) : ceci protège l'ÉCRAN ; la base protège les données (has_role exige aal2).
export type RaisonRefus =
  | "session"
  | "aucune_eglise"
  | "aal1"
  // Lot E3 : aal2, mais administration verrouillée (inactivité) ou code de plus de 12 heures : le code seulement
  | "code"
  | "eglise_active"
  | "fiche";

export type AccesAdmin =
  | { ok: true; utilisateur: SessionUser; eglise: AdminChurch; personne: CurrentPerson }
  | { ok: false; raison: RaisonRefus };

export const verifierAccesAdmin = cache(async (): Promise<AccesAdmin> => {
  const [utilisateur, contexte] = await Promise.all([getSessionUser(), getAdminContext()]);
  if (utilisateur === null || contexte === null) return { ok: false, raison: "session" };
  if (contexte.churches.length === 0) return { ok: false, raison: "aucune_eglise" };
  if (utilisateur.aal !== "aal2") return { ok: false, raison: "aal1" };
  if (await administrationVerrouillee()) return { ok: false, raison: "code" };
  // V02-16 : un appareil déconnecté à distance garde un jeton valable, mais plus de session
  if (!contexte.sessionActive) return { ok: false, raison: "session" };

  if (contexte.activeChurch === null) return refusInattendu("eglise_active");
  if (contexte.person === null) return refusInattendu("fiche");
  return { ok: true, utilisateur, eglise: contexte.activeChurch, personne: contexte.person };
});

function refusInattendu(raison: "eglise_active" | "fiche"): AccesAdmin {
  journaliser("admin.acces_incoherent", { code: raison });
  return { ok: false, raison };
}

// Les refus qui ne sont PAS la faute de la personne : la connexion les montre comme une erreur technique
export function estRefusInattendu(raison: RaisonRefus): boolean {
  return raison === "eglise_active" || raison === "fiche";
}
