import { z } from "zod";

// V03-13 · Le registre des modules optionnels (cahier 4.12, décision 5). Un module se vérifie à TROIS endroits
// (règle 11) : l'interface et le serveur (hasModule, ici), la base (public.has_module, pour les politiques RLS).
// La liste est la même que public.module_keys() (migration community_modules_access) : un test pgTAP et un test Vitest
// la comparent à la même liste écrite.
// Les noms et descriptions sont dans fr.json (admin.acces.modules.<clé>).
export const MODULE_KEYS = [
  "presences",
  "pastoral_care",
  "donations",
  "live",
  "announcements",
  "agenda",
  "birthdays",
  "streak",
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

// Dépendances : un module qui en demande un autre (la base applique la même règle)
export const MODULE_DEPENDENCIES: Readonly<Partial<Record<ModuleKey, ModuleKey>>> = {
  streak: "presences",
};

// Le module est-il actif ? « actifs » : la liste lue dans la base (church_modules). Fermé par défaut : inconnu = non.
export function hasModule(actifs: Iterable<string>, key: ModuleKey): boolean {
  for (const actif of actifs) if (actif === key) return true;
  return false;
}

// Le formulaire « Activer / Désactiver » d'un module (validé côté serveur, règle 4)
export const moduleToggleSchema = z.object({
  key: z.enum(MODULE_KEYS),
  enabled: z.enum(["oui", "non"]).transform((v) => v === "oui"),
});
