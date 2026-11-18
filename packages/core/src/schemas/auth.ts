import { z } from "zod";

// Ce que la personne saisit pour se connecter (V02-07), validé côté serveur (règle 4) même si le formulaire valide déjà.

// Un courriel : sans espaces autour, en minuscules (comme persons.email), 254 caractères au plus
export const loginEmailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

// Le code reçu par courriel : 6 chiffres exactement (otp_length de Supabase Auth). Les espaces sont retirés : une
// personne qui recopie « 920 236 » ne doit pas être bloquée.
export const loginCodeSchema = z
  .string()
  .transform((code) => code.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^[0-9]{6}$/));

// Les paramètres du lien du courriel de connexion (/auth/confirmer?token_hash=…&type=email). Seul le type « email »
// est accepté : ce lien ne sert ni à une invitation, ni à un changement de mot de passe.
export const emailLinkParamsSchema = z.object({
  token_hash: z.string().regex(/^[A-Za-z0-9_-]{16,200}$/),
  type: z.literal("email"),
});

// Le mot de passe saisi à la CONNEXION (V02-08) : non vide, 128 caractères au plus. La règle des 12 caractères est
// vérifiée à la création du mot de passe (V02-10), jamais ici : un message « trop court » à la connexion dirait
// quelque chose du compte. Le mot de passe n'est jamais transformé (pas de trim : une espace peut en faire partie).
export const loginPasswordSchema = z.string().min(1).max(128);
