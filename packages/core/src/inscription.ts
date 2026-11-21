import { z } from "zod";

// V03-02, V03-03, V03-04 · Les étapes de l'inscription d'un nouveau venu. Un schéma par étape, le MÊME dans le
// formulaire (pour guider) et dans l'action serveur (qui revalide tout : règle 4).

// La version du texte du consentement (fr.json : fidele.inscription.consentement). Si le texte change, la version change,
// et un nouveau consentement est demandé.
export const CONSENT_VERSION = "v1";

export const HEARD_FROM = ["friend", "family", "social", "passing_by", "event", "other"] as const;
// Membre d'une autre église de la communauté ? « passing » : de passage (visiteur, son église reste la sienne) ;
// « joining » : faire de cette église son église (nouveau venu au pilote ; le transfert complet arrive en 2027)
export const OTHER_CHURCH = ["none", "passing", "joining"] as const;

const AGE_AUTONOMIE = 14;

// L'âge en années révolues à une date donnée
export function ageAu(naissance: string, aujourdhui: Date): number {
  const [a, m, j] = naissance.split("-").map(Number) as [number, number, number];
  let age = aujourdhui.getUTCFullYear() - a;
  if (
    aujourdhui.getUTCMonth() + 1 < m ||
    (aujourdhui.getUTCMonth() + 1 === m && aujourdhui.getUTCDate() < j)
  )
    age--;
  return age;
}

const nom = z.string().trim().min(1).max(100);
const courriel = z.email().max(254);
const telephone = z.string().regex(/^\+?[0-9 ().-]{7,20}$/);

// Étape « Votre fiche » : un seul champ « Courriel ou téléphone », comme la planche
export const etapeIdentiteSchema = z
  .object({
    prenom: nom,
    nom,
    sexe: z.enum(["male", "female"]),
    contact: z.string().trim().min(3).max(254),
    naissance: z.union([z.literal(""), z.iso.date()]).default(""),
    connu: z.enum(HEARD_FROM),
    autreEglise: z.enum(OTHER_CHURCH),
  })
  .superRefine((v, ctx) => {
    const estCourriel = v.contact.includes("@");
    if (
      estCourriel
        ? !courriel.safeParse(v.contact.toLowerCase()).success
        : !telephone.safeParse(v.contact).success
    ) {
      ctx.addIssue({ code: "custom", path: ["contact"], message: "contact" });
    }
    if (v.naissance !== "") {
      const age = ageAu(v.naissance, new Date());
      if (v.naissance < "1900-01-01" || age < 0) {
        ctx.addIssue({ code: "custom", path: ["naissance"], message: "naissance" });
      } else if (age < AGE_AUTONOMIE) {
        // Un enfant de moins de 14 ans est inscrit par un parent (V03-05)
        ctx.addIssue({ code: "custom", path: ["naissance"], message: "mineur" });
      }
    }
  });

// Étape « Votre foyer » (V03-05) : les enfants de moins de 14 ans (l'âge d'autonomie par défaut ; la base applique le
// réglage de l'église), sans compte, inscrits avec le consentement du parent. Prénom et date de naissance : ils prennent
// le nom du parent (l'accueil corrige si besoin). La date complète, pas l'année seule : l'autonomie se compte au jour près.
export const MAX_ENFANTS = 10;
const enfantSchema = z
  .object({ prenom: nom, naissance: z.iso.date(), present: z.boolean().optional() })
  .superRefine((v, ctx) => {
    const age = ageAu(v.naissance, new Date());
    if (age < 0 || v.naissance < "1900-01-01") {
      ctx.addIssue({ code: "custom", path: ["naissance"], message: "naissance" });
    } else if (age >= AGE_AUTONOMIE) {
      // À partir de 14 ans, le jeune s'inscrit lui-même
      ctx.addIssue({ code: "custom", path: ["naissance"], message: "autonome" });
    }
  });
export const etapeFoyerSchema = z
  .object({
    enfants: z.array(enfantSchema).max(MAX_ENFANTS).default([]),
    consentementParental: z.union([z.literal("oui"), z.literal("")]).default(""),
  })
  .superRefine((v, ctx) => {
    if (v.enfants.length > 0 && v.consentementParental !== "oui") {
      ctx.addIssue({ code: "custom", path: ["consentementParental"], message: "parental" });
    }
  });

// Étape « Vos données » : le consentement, à la version du texte affiché
export const etapeConsentementSchema = z.object({
  consentement: z.literal("oui"),
  version: z.literal(CONSENT_VERSION),
});

// Tout le parcours, revalidé par le serveur, et ce qu'il en tire
export const inscriptionSchema = z
  .object({
    identite: etapeIdentiteSchema,
    foyer: etapeFoyerSchema,
    consentement: etapeConsentementSchema,
  })
  .transform(({ identite, foyer }) => {
    const estCourriel = identite.contact.includes("@");
    return {
      prenom: identite.prenom,
      nom: identite.nom,
      sexe: identite.sexe,
      email: estCourriel ? identite.contact.toLowerCase() : null,
      telephone: estCourriel ? null : identite.contact,
      naissance: identite.naissance === "" ? null : identite.naissance,
      connu: identite.connu,
      statut: identite.autreEglise === "passing" ? ("visitor" as const) : ("newcomer" as const),
      consentVersion: CONSENT_VERSION,
      enfants: foyer.enfants.map((e) => ({
        prenom: e.prenom,
        naissance: e.naissance,
        ...(e.present !== undefined ? { present: e.present } : {}),
      })),
    };
  });
export type Inscription = z.infer<typeof inscriptionSchema>;
