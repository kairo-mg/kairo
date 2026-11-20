import { z } from "zod";
import { MEMBERSHIP_STATUSES } from "./schemas/roles";

// V03-08, V03-12 · La recherche dans la liste des fidèles, et l'assignation d'une tribu. Validées côté serveur
// (règle 4) ; une valeur invalide devient « pas de filtre » (une adresse trafiquée n'affiche pas d'erreur).

// Le texte cherché : 60 caractères au plus, espaces autour retirés. Il ne sert qu'à comparer des noms côté serveur :
// il n'est jamais assemblé dans une requête.
export const peopleFilterSchema = z.object({
  q: z.string().trim().max(60).catch("").default(""),
  tribu: z
    .union([z.uuid(), z.literal("aucune")])
    .optional()
    .catch(undefined),
  statut: z.enum(MEMBERSHIP_STATUSES).optional().catch(undefined),
});
export type PeopleFilter = z.infer<typeof peopleFilterSchema>;

// « Élise » et « elise » se trouvent : minuscules, sans accents
export function normaliserNom(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

// Le nom correspond-il à la recherche ? (chaque mot cherché doit apparaître dans le prénom ou le nom)
export function correspondAuNom(recherche: string, prenom: string, nom: string): boolean {
  const mots = normaliserNom(recherche).split(/\s+/).filter(Boolean);
  if (mots.length === 0) return true;
  const complet = normaliserNom(`${prenom} ${nom}`);
  return mots.every((mot) => complet.includes(mot));
}

// Assigner une tribu : la personne (son appartenance) et la tribu, ou « aucune »
export const tribeAssignSchema = z.object({
  membershipId: z.uuid(),
  tribu: z.union([z.uuid(), z.literal("aucune")]).transform((v) => (v === "aucune" ? null : v)),
});

// L'identifiant d'une fiche dans l'adresse (/admin/fideles/<appartenance>) : un identifiant, rien d'autre
export const membershipIdSchema = z.uuid();
