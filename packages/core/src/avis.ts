import { z } from "zod";

// V08-02 · « Donner mon avis » pendant la bêta (cahier 7) : un message court, et l'écran d'où il vient. Le tri (bloquant,
// important, plus tard) suit la fiche 0.8.0 (V08-03). La base revérifie tout (submit_feedback, triage_feedback).
export const SEVERITES_AVIS = ["blocking", "important", "later"] as const;
export type SeveriteAvis = (typeof SEVERITES_AVIS)[number];

// Un chemin de l'application (« /agenda »), jamais une adresse externe ni « //ailleurs »
const cheminSchema = z
  .string()
  .trim()
  .max(200)
  .regex(/^\/(?!\/)[^\s]*$/);

export const avisSchema = z.object({
  page: cheminSchema,
  message: z.string().trim().min(1).max(2000),
});

export const triAvisSchema = z.object({
  feedbackId: z.uuid(),
  severity: z.enum(SEVERITES_AVIS),
  done: z.preprocess((v) => v === "oui", z.boolean()),
});

// L'écran d'origine passé dans l'adresse (?depuis=/agenda) : gardé s'il est un chemin valable, sinon le repli
export function pageDOrigine(valeur: unknown, repli: string): string {
  const lu = cheminSchema.safeParse(valeur);
  return lu.success ? lu.data : repli;
}
