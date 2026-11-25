import { z } from "zod";

// Lot 30 · Le tableau de bord (cahier 4.9). Les filtres viennent de l'adresse (?periode=&tribu=&type=), validés par Zod ;
// une valeur inconnue revient au défaut (le mois, toutes les tribus, tous les cultes). La base revérifie tout.
export const PERIODES = ["month", "quarter", "year"] as const;
export type Periode = (typeof PERIODES)[number];

export const filtresTableauSchema = z.object({
  periode: z.enum(PERIODES).catch("month"),
  tribu: z.uuid().optional().catch(undefined),
  type: z.uuid().optional().catch(undefined),
});
export type FiltresTableau = z.infer<typeof filtresTableauSchema>;

export function lireFiltresTableau(
  params: Record<string, string | string[] | undefined>,
): FiltresTableau {
  const premier = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return filtresTableauSchema.parse({
    periode: premier(params.periode),
    tribu: premier(params.tribu),
    type: premier(params.type),
  });
}

// L'écart avec une référence (« +7 par rapport à la moyenne ») : null si l'un des deux manque
export function ecart(
  valeur: number | null | undefined,
  reference: number | null | undefined,
): number | null {
  if (valeur === null || valeur === undefined || reference === null || reference === undefined)
    return null;
  return valeur - reference;
}

// La largeur d'une barre en douzièmes (0 à 12) : l'échelle de Tailwind, sans style= (règle 10). Une part non nulle
// se voit toujours (au moins 1/12).
export function douziemes(part: number, total: number): number {
  if (total <= 0 || part <= 0) return 0;
  return Math.min(12, Math.max(1, Math.round((part / total) * 12)));
}
