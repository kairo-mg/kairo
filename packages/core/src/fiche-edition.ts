import { z } from "zod";
import { telephone } from "./moi";

// Lot H1 · Corriger la fiche d'un fidèle et son foyer depuis l'administration. La base revérifie tout
// (admin_update_person, admin_*_household : rôle, session, église, compte, doublon de courriel, fiche archivée) ; ces
// schémas lisent le formulaire (règle 4) et la réponse de admin_person_household.
const vide = z.literal("").transform(() => null);
const oui = z.literal("oui");

export const ficheEditionSchema = z
  .object({
    membershipId: z.uuid(),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    phone: telephone.or(vide),
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)).or(vide),
    // Le sexe et la date de naissance ne sont envoyés que par le pasteur et le super admin (« prive »)
    prive: oui.optional().transform((v) => v === "oui"),
    sex: z.enum(["female", "male"]).or(vide).optional(),
    birthDate: z.iso.date().or(vide).optional(),
  })
  .transform((f) => ({
    ...f,
    sex: f.prive ? (f.sex ?? null) : null,
    birthDate: f.prive ? (f.birthDate ?? null) : null,
  }));
export type FicheEdition = z.infer<typeof ficheEditionSchema>;

// Le foyer d'une personne (elle en est responsable) : le créer ou le dissoudre
export const foyerResponsableSchema = z.object({ membershipId: z.uuid() });

// Ajouter un enfant : l'accord du parent est constaté par l'équipe (case cochée), comme à l'inscription
export const foyerEnfantSchema = z.object({
  membershipId: z.uuid(),
  enfant: z.uuid(),
  accord: oui,
});

// Retirer une personne d'un foyer : la ligne du foyer
export const foyerRetraitSchema = z.object({ membershipId: z.uuid(), ligne: z.uuid() });

// Ce que rend admin_person_household
const nom = { first_name: z.string(), last_name: z.string() };
export const personneFoyerSchema = z.object({
  person: z.object({
    ...nom,
    sex: z.enum(["male", "female"]).nullable(),
    birth_date: z.iso.date().nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    has_account: z.boolean(),
  }),
  can_edit: z.boolean(),
  can_edit_private: z.boolean(),
  households: z.array(
    z.object({
      id: z.uuid(),
      responsible_person_id: z.uuid(),
      members: z.array(
        z.object({
          id: z.uuid(),
          person_id: z.uuid(),
          ...nom,
          relation: z.enum(["responsible", "child"]),
          membership_id: z.uuid().nullable(),
        }),
      ),
    }),
  ),
  candidates: z.array(z.object({ membership_id: z.uuid(), ...nom })).max(2000),
});
export type PersonneFoyer = z.infer<typeof personneFoyerSchema>;
