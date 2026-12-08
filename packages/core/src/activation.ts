import { z } from "zod";

// V02-10 · Activation d'un compte invité : le mot de passe choisi, et les codes de secours.

// Le mot de passe CHOISI à l'activation : 12 caractères au moins (cahier 6.6, et minimum_password_length de Supabase
// Auth), 128 au plus. Pas de règle de composition imposée (une longue phrase vaut mieux qu'un mot compliqué), mais il
// ne doit pas contenir le courriel. Les deux saisies doivent être identiques.
export const MOT_DE_PASSE_MINIMUM = 12;

export function newPasswordSchema(email: string) {
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  return z
    .object({ password: z.string().min(MOT_DE_PASSE_MINIMUM).max(128), confirmation: z.string() })
    .refine((v) => v.password === v.confirmation, { path: ["confirmation"], message: "differents" })
    .refine((v) => local.length < 3 || !v.password.toLowerCase().includes(local), {
      path: ["password"],
      message: "courriel",
    });
}

// Les codes de secours : 10 codes de 10 caractères (alphabet sans 0/O ni 1/I/L, pour qu'un aîné les recopie sans
// erreur), écrits « ABCDE-FGHJK ». ~50 bits chacun. Montrés UNE fois ; la base ne garde que leurs empreintes SHA-256.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

type WebCrypto = {
  getRandomValues<T extends Uint8Array>(tableau: T): T;
  subtle: { digest(algorithme: string, donnees: Uint8Array): Promise<ArrayBuffer> };
};
const webCrypto = (globalThis as unknown as { crypto: WebCrypto }).crypto;
const encodeur = new (
  globalThis as unknown as { TextEncoder: new () => { encode(s: string): Uint8Array } }
).TextEncoder();

function unCode(): string {
  // Tirage sans biais : on rejette les octets au-delà du plus grand multiple de la taille de l'alphabet
  const limite = 256 - (256 % ALPHABET.length);
  let code = "";
  while (code.length < 10) {
    for (const octet of webCrypto.getRandomValues(new Uint8Array(16))) {
      if (octet < limite && code.length < 10) code += ALPHABET[octet % ALPHABET.length];
    }
  }
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

export function generateRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < 10) codes.add(unCode());
  return [...codes];
}

// La forme comparée : majuscules, sans tiret ni espace (« abcde fghjk » = « ABCDE-FGHJK »)
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]+/g, "");
}

export async function hashRecoveryCode(code: string): Promise<string> {
  const empreinte = await webCrypto.subtle.digest(
    "SHA-256",
    encodeur.encode(normalizeRecoveryCode(code)),
  );
  return [...new Uint8Array(empreinte)].map((o) => o.toString(16).padStart(2, "0")).join("");
}
