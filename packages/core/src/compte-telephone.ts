import { z } from "zod";
import { loginEmailSchema } from "./schemas/auth";

// Décision 35 · Un compte créé avec un téléphone seulement : Supabase ne connecte pas par téléphone sans service de
// SMS, alors le compte porte une adresse INTERNE, jamais écrite à personne (« .invalid » est un domaine réservé : aucun
// courriel n'y part). Elle sert seulement au serveur pour ouvrir la session ; la personne, elle, voit son numéro.
export const DOMAINE_SANS_COURRIEL = "sans-courriel.invalid";

type Aleatoire = { randomUUID(): string; getRandomValues<T extends Uint8Array>(tableau: T): T };
const aleatoire = (globalThis as unknown as { crypto: Aleatoire }).crypto;

export function adresseInterne(): string {
  return `${aleatoire.randomUUID()}@${DOMAINE_SANS_COURRIEL}`;
}

export function estAdresseInterne(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase().endsWith(`@${DOMAINE_SANS_COURRIEL}`);
}

// Le mot de passe PROVISOIRE d'un compte ouvert directement à l'inscription : 48 caractères aléatoires, jamais montrés.
// Il ouvre la session sans toucher aux codes par courriel (le code de confirmation peut partir aussitôt). Le compte est
// marqué « mot_de_passe_provisoire » : la personne choisit ensuite le sien sans avoir à donner celui-ci.
export function motDePasseProvisoire(): string {
  // 48 caractères parmi 64 (6 bits chacun : 288 bits) ; 256 = 4 × 64, donc aucun biais
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let texte = "";
  for (const o of aleatoire.getRandomValues(new Uint8Array(48))) texte += ALPHABET[o % 64];
  return texte;
}

// L'identifiant de connexion avec un mot de passe : un courriel (s'il contient « @ ») ou un numéro de téléphone. Le
// numéro est normalisé par la base, d'après le pays de l'église (normalize_phone).
const telephoneSaisi = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ().-]{7,24}$/);
export const identifiantConnexionSchema = z.string().transform((valeur, ctx) => {
  const texte = valeur.trim();
  if (texte.includes("@")) {
    const courriel = loginEmailSchema.safeParse(texte);
    if (courriel.success) return { type: "courriel" as const, valeur: courriel.data };
  } else {
    const telephone = telephoneSaisi.safeParse(texte);
    if (telephone.success) return { type: "telephone" as const, valeur: telephone.data };
  }
  ctx.addIssue({ code: "custom", message: "identifiant" });
  return z.NEVER;
});
export type IdentifiantConnexion = z.output<typeof identifiantConnexionSchema>;

// Un numéro international (chiffres seulement, comme Supabase le garde) écrit pour la lecture : « +1 450 555 0142 »
// pour l'Amérique du Nord, sinon « +<chiffres> ».
export function telephoneLisible(chiffres: string | null | undefined): string {
  const n = (chiffres ?? "").replace(/[^0-9]/g, "");
  if (n === "") return "";
  if (n.length === 11 && n.startsWith("1"))
    return `+1 ${n.slice(1, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
  return `+${n}`;
}
