import { z } from "zod";

// Visite guidée des boutons (hors plan, avant le gel) · Au premier passage dans un espace, une courte visite montre les
// boutons principaux. On s'en souvient PAR COMPTE (Supabase Auth, user_metadata : visite_fidele, visite_admin), sans
// table ni migration, et sur l'appareil (localStorage) pour ne pas la remontrer avant le prochain jeton.
// user_metadata est écrit par la personne elle-même : ce n'est qu'une préférence d'affichage, jamais un droit.
// VERSION_VISITE : on l'augmente quand la visite change assez pour être remontrée à tout le monde.
export const VERSION_VISITE = 1;

export const espaceVisiteSchema = z.enum(["fidele", "admin"]);
export type EspaceVisite = z.infer<typeof espaceVisiteSchema>;

// La clé dans user_metadata (au premier niveau : updateUser fusionne les clés, il ne remplace pas l'objet)
export function cleVisite(espace: EspaceVisite): `visite_${EspaceVisite}` {
  return `visite_${espace}`;
}

// La clé sur l'appareil (localStorage), avec la version : une nouvelle visite a une nouvelle clé
export function cleStockageVisite(espace: EspaceVisite): string {
  return `kairo.visite.${espace}.v${VERSION_VISITE}`;
}

const metadonneesSchema = z.object({
  user_metadata: z.record(z.string(), z.unknown()).optional(),
});

// La visite est-elle encore à montrer à ce compte ? Lu dans le jeton vérifié (getClaims). Sans jeton lisible : non
// (personne n'est connecté). Une valeur absente, illisible ou d'une version plus ancienne : oui.
export function visiteAFaire(claims: unknown, espace: EspaceVisite): boolean {
  const lu = metadonneesSchema.safeParse(claims);
  if (!lu.success || claims === null || claims === undefined) return false;
  const vue = lu.data.user_metadata?.[cleVisite(espace)];
  return !(typeof vue === "number" && Number.isInteger(vue) && vue >= VERSION_VISITE);
}
