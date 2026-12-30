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

// La longueur d'une barre, en pourcentage exact (0 à 100, au dixième) : deux montants différents ont deux longueurs
// différentes. Une part non nulle se voit toujours (au moins 1 %).
export function pourcentageBarre(part: number, total: number): number {
  if (total <= 0 || part <= 0) return 0;
  return Math.min(100, Math.max(1, Math.round((part / total) * 1000) / 10));
}
