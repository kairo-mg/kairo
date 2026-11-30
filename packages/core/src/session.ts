import { z } from "zod";

// La personne connectée, telle que le reste du code la voit (V02-01).
// On ne garde que ce qui sert à décider : qui (userId) et à quel niveau d'assurance (aal).
//   aal1 = un seul facteur (mot de passe, lien magique) ; aal2 = double authentification vérifiée (V02-10, V02-11).
// Les droits (rôles, église, périmètre) ne viennent PAS du jeton : ils sont dans la base, et la RLS décide.
export type SessionUser = {
  userId: string;
  aal: "aal1" | "aal2";
  sessionId: string;
};

// Les revendications d'un jeton vérifié (getClaims). On les relit quand même : un jeton signé peut venir d'un autre
// type de compte (anonyme, service), et on ne laisse passer que ce qu'on attend.
const claimsSchema = z.object({
  sub: z.uuid(),
  aal: z.enum(["aal1", "aal2"]),
  session_id: z.uuid(),
  role: z.literal("authenticated"),
  is_anonymous: z.literal(false).optional(),
});

// null si les revendications ne sont pas celles d'une personne connectée normalement. Jamais d'exception.
export function toSessionUser(claims: unknown): SessionUser | null {
  const lu = claimsSchema.safeParse(claims);
  if (!lu.success) return null;
  return { userId: lu.data.sub, aal: lu.data.aal, sessionId: lu.data.session_id };
}

// V02-16 · L'identifiant d'une session (un appareil), envoyé par le formulaire « Déconnecter » de « Mes appareils »
export const sessionIdSchema = z.uuid();

// Lot E2 · Après une inscription sur place avec connexion directe, l'adresse n'est pas encore confirmée : marque posée
// par le serveur dans app_metadata (la personne ne peut pas l'écrire). Vrai seulement si la marque vaut exactement true.
const marqueSchema = z.object({
  app_metadata: z.object({ adresse_a_confirmer: z.literal(true) }),
});
export function adresseAConfirmer(claims: unknown): boolean {
  return marqueSchema.safeParse(claims).success;
}

// Lot E3 · Le code de l'application d'authentification a-t-il été vérifié il y a moins de `maxSecondes` ? Lu dans
// `amr` (les méthodes d'authentification du jeton, chacune avec son heure en secondes) : une entrée « totp » assez
// récente. Faux si rien n'est lisible : on redemande le code plutôt que d'ouvrir.
const amrSchema = z.object({
  amr: z.array(z.object({ method: z.string(), timestamp: z.number() })),
});
export function verificationTotpRecente(
  claims: unknown,
  maintenantMs: number,
  maxSecondes: number,
): boolean {
  const lu = amrSchema.safeParse(claims);
  if (!lu.success) return false;
  const depuis = maintenantMs / 1000 - maxSecondes;
  return lu.data.amr.some((m) => m.method === "totp" && m.timestamp >= depuis);
}
