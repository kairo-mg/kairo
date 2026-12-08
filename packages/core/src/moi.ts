import { z } from "zod";

// Lot 26 · « Moi » : la prochaine étape suggérée (V06-22), la fiche modifiable et les enregistrés (V06-25), les
// réglages de la personne (V06-26). La base revérifie tout (contraintes de persons, fonctions de la personne connectée).

export type ProchaineEtape = "integration" | "baptism" | "commitment" | "tribe" | "department";

// Cahier 4.18 · Selon le statut : un nouveau venu ou une personne de l'assemblée voit d'abord la première étape exigée
// par son église pour devenir membre (V05-08) qu'elle n'a pas encore faite ; ensuite, rejoindre une tribu, puis un
// département (servir). Un membre sans département : rejoindre un département. Rien sinon (jamais d'insistance).
export function prochaineEtape(parcours: {
  statut: string;
  aUneTribu: boolean;
  departements: number;
  exigences: readonly string[];
  faites: readonly string[];
}): ProchaineEtape | null {
  const enChemin = parcours.statut === "newcomer" || parcours.statut === "assembly";
  if (enChemin) {
    for (const etape of ["integration", "baptism", "commitment", "tribe"] as const) {
      if (!parcours.exigences.includes(etape)) continue;
      if (etape === "tribe" ? !parcours.aUneTribu : !parcours.faites.includes(etape)) return etape;
    }
  }
  if (!enChemin && parcours.statut !== "member") return null;
  if (!parcours.aUneTribu && enChemin) return "tribe";
  if (parcours.departements === 0) return "department";
  return null;
}

export const telephone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ().-]{7,20}$/);
const vide = z.literal("").transform(() => null);

// La fiche modifiable : le courriel sert à la connexion, il ne se change pas ici
export const profilSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  sex: z.enum(["female", "male"]).or(vide),
  birthDate: z.iso.date().or(vide),
  phone: telephone.or(vide),
});
export type Profil = z.infer<typeof profilSchema>;

export const enregistrerSchema = z.discriminatedUnion("kind", [
  z.object({
    churchId: z.uuid(),
    kind: z.literal("verse"),
    verseDay: z.coerce.number().int().min(1).max(366),
  }),
  z.object({ churchId: z.uuid(), kind: z.literal("message"), messageId: z.uuid() }),
  z.object({ churchId: z.uuid(), kind: z.literal("service"), serviceId: z.uuid() }),
]);
export const retirerEnregistreSchema = z.object({ id: z.uuid() });

export const anniversaireSchema = z.object({ visibility: z.enum(["leaders", "nobody"]) });

// Supprimer mon compte : la case « je comprends » ET le nom complet tapé (la base revérifie le nom)
export const suppressionCompteSchema = z.object({
  comprends: z.literal("on"),
  confirmation: z.string().trim().min(3).max(201),
});
