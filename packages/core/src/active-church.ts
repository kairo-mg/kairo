import { z } from "zod";

// V02-13 · L'église ACTIVE de l'administration : celle dont la personne voit et gère les données.
//
// Le choix vient d'un cookie, donc du navigateur : il n'est JAMAIS cru sur parole. Il n'est retenu que s'il désigne une
// église que la personne administre (liste lue dans la base, admin_churches) ; sinon, la première de la liste.
// Les droits suivent ce choix à l'écran ; dans la base, la RLS vérifie de toute façon chaque ligne par église.

// Ce que le formulaire du sélecteur envoie : l'identifiant d'une église
export const activeChurchChoiceSchema = z.uuid();

export function chooseActiveChurch<T extends { id: string }>(
  churches: readonly T[],
  choice: string | null | undefined,
): T | null {
  const parsed = activeChurchChoiceSchema.safeParse(choice);
  if (parsed.success) {
    const chosen = churches.find((church) => church.id === parsed.data);
    if (chosen !== undefined) return chosen;
  }
  return churches[0] ?? null;
}
