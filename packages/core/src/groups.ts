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
