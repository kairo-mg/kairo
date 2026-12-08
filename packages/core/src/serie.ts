import { z } from "zod";

// V06-21 · La série de présences (décision 17). Le calcul est dans la base (my_streak) ; ici, ce que l'écran envoie
// (la pause, la reprise) et le choix des textes. La base revérifie tout (pause maximale, une pause à la fois).

export const pauseSerieSchema = z.object({
  churchId: z.uuid(),
  // La date de retour (dernier jour de la pause), choisie dans un champ date
  jusquau: z.iso.date(),
});
export const reprendreSerieSchema = z.object({ churchId: z.uuid() });

export type EtatSemaine = "present" | "pending" | "excused" | "none" | "absent";

// Le message sous le nombre (planche « serie ») : jamais culpabilisant (règle 16). Après une coupure, la lampe qui se
// rallume dit « Content de vous revoir ! », jamais « vous avez perdu votre série ».
export function messageSerie(serie: {
  actuelle: number;
  allumee: boolean;
  deRetour: boolean;
}): "deRetour" | "allumee" | "prolonger" | "commencer" {
  if (serie.allumee) return serie.deRetour ? "deRetour" : "allumee";
  return serie.actuelle > 0 ? "prolonger" : "commencer";
}

// Les 12 dernières semaines : la date sous la 1re, la 5e, la 9e et la 12e case, comme la planche
export function etiquetteSemaine(index: number, total: number): boolean {
  return index === total - 1 || index % 4 === 0;
}

// Les initiales de la carte de membre (« Grâce Koffi » → « GK ») ; la photo arrive avec V06-23
export function initiales(prenom: string, nom: string): string {
  const premiere = (mot: string) => [...mot.trim()][0]?.toLocaleUpperCase("fr") ?? "";
  return `${premiere(prenom)}${premiere(nom)}`;
}

// La dernière date de retour permise (aujourd'hui compris) pour une pause de N semaines
export function retourMaximal(aujourdhui: string, semaines: number): string {
  const jour = new Date(`${aujourdhui}T00:00:00Z`);
  jour.setUTCDate(jour.getUTCDate() + semaines * 7 - 1);
  return jour.toISOString().slice(0, 10);
}
