// Le résultat d'une action serveur de l'administration (V03-10, V03-14) : ce que le formulaire affiche ensuite.
export type EtatAction =
  | { etat: "pret" }
  | { etat: "fait" }
  | { etat: "erreur"; erreur: "formulaire" | "refus" | "deja" | "lie" | "technique" };

// L'erreur de la base, pour l'écran : refus de droit, doublon, groupe encore lié (responsable), valeur hors limites
export function erreurDeLaBase(code: string | undefined): EtatAction {
  if (code === "42501") return { etat: "erreur", erreur: "refus" };
  if (code === "23505") return { etat: "erreur", erreur: "deja" };
  if (code === "23503") return { etat: "erreur", erreur: "lie" };
  if (code === "23514") return { etat: "erreur", erreur: "formulaire" };
  return { etat: "erreur", erreur: "technique" };
}
