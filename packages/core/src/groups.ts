import { z } from "zod";

// V03-10, V03-14 · Les formulaires des tribus, départements et réglages de l'église. La base applique les mêmes limites
// (contraintes et fonctions) et reste la protection ; ces schémas valident l'entrée côté serveur (règle 4).
export const GROUP_TYPES = ["tribe", "department"] as const;
export type GroupType = (typeof GROUP_TYPES)[number];

export const groupNameSchema = z.string().trim().min(1).max(80);

export const groupCreateSchema = z.object({
  type: z.enum(GROUP_TYPES),
  name: groupNameSchema,
});
export const groupRenameSchema = z.object({
  type: z.enum(GROUP_TYPES),
  groupId: z.uuid(),
  name: groupNameSchema,
});
export const groupArchiveSchema = z.object({
  type: z.enum(GROUP_TYPES),
  groupId: z.uuid(),
});

// Lot H2 · Retirer une personne d'un département (son responsable, le pasteur, le super admin ; la base décide)
export const departmentRemoveSchema = z.object({ membershipId: z.uuid(), departement: z.uuid() });

// Qui peut demander à entrer dans un département (cahier 4.3, V03-11)
export const DEPT_JOIN_POLICIES = ["all", "assembly_and_members", "members"] as const;

// Les réglages : seuil d'absence (en dimanches de suite), politique d'adhésion, durée de conservation des notes (ans)
export const churchSettingsSchema = z.object({
  absenceThreshold: z.coerce.number().int().min(1).max(12),
  deptJoinPolicy: z.enum(DEPT_JOIN_POLICIES),
  notesRetentionYears: z.coerce.number().int().min(1).max(10),
});
export type ChurchSettingsForm = z.infer<typeof churchSettingsSchema>;

// V03-11 · Demander à entrer dans un département, le quitter ; décider d'une demande
export const departmentIdSchema = z.uuid();
export const departmentDecisionSchema = z.object({
  requestId: z.uuid(),
  decision: z.enum(["accepter", "refuser"]),
});

// Socle de la planche (3 décembre 2026) · L'icône d'un département : un mot d'une LISTE FERMÉE (comme les polices du
// thème), que l'interface traduit en une icône de @kairo/ui. La même liste est dans la base (departments_icon_valid,
// migration planche_socle) : si l'une change, on change les deux.
export const DEPARTMENT_ICONS = [
  "music",
  "door",
  "smile",
  "camera",
  "heart",
  "users",
  "megaphone",
  "chat",
  "home",
  "lamp",
] as const;
export type DepartmentIcon = (typeof DEPARTMENT_ICONS)[number];

// Un département sans icône choisie (Structures) ne prend plus toujours la même : l'icône se devine d'après son nom
// (« Chantres » : musique, « Accueil » : porte…), sinon l'icône neutre « layers ». Un choix fait dans Structures passe
// toujours avant. Les mots sont comparés sans accents ni majuscules, au début d'un mot du nom.
const ICONE_PAR_MOT: readonly (readonly [DepartmentIcon, readonly string[]])[] = [
  ["music", ["chant", "chor", "louange", "musi", "adoration", "orchestre"]],
  [
    "camera",
    ["media", "video", "audiovisuel", "photo", "image", "son", "technique", "sonorisation"],
  ],
  ["megaphone", ["communication", "annonce", "evangeli", "mission"]],
  ["door", ["accueil", "protocole", "huissier", "hospitalite", "ordre"]],
  ["smile", ["enfant", "ecole", "jeune", "ado", "garderie"]],
  ["lamp", ["priere", "intercession", "veille", "enseignement", "parole", "bible"]],
  ["heart", ["social", "entraide", "compassion", "diacon", "visite", "soin", "sante", "benevol"]],
  [
    "home",
    ["entretien", "menage", "assainissement", "nettoyage", "logistique", "maison", "decoration"],
  ],
  ["users", ["femme", "homme", "couple", "famille", "integration", "suivi"]],
  ["chat", ["conseil", "ecoute", "relation"]],
];

function motsDuNom(nom: string): string[] {
  return nom
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((mot) => mot.length > 0);
}

export function iconeDuDepartement(
  nom: string,
  icone: DepartmentIcon | null | undefined,
): DepartmentIcon | "layers" {
  if (icone) return icone;
  const mots = motsDuNom(nom);
  const trouvee = ICONE_PAR_MOT.find(([, debuts]) =>
    mots.some((mot) => debuts.some((debut) => mot.startsWith(debut))),
  );
  return trouvee?.[0] ?? "layers";
}

// Le lien d'invitation d'un groupe WhatsApp de tribu : seulement https://chat.whatsapp.com/<code>. Jamais une autre
// adresse : le bouton « Rejoindre le groupe WhatsApp » ne doit mener nulle part ailleurs. Vide : le lien est retiré.
export const WHATSAPP_GROUP_LINK = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}$/;
export const groupPresentationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("department"),
    groupId: z.uuid(),
    icon: z.enum(DEPARTMENT_ICONS).nullable(),
  }),
  z.object({
    type: z.literal("tribe"),
    groupId: z.uuid(),
    whatsapp: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .pipe(z.string().regex(WHATSAPP_GROUP_LINK).nullable()),
  }),
]);
export type GroupPresentation = z.infer<typeof groupPresentationSchema>;
