import { z } from "zod";

// V02-15 · Le crochet d'envoi de courriels de Supabase Auth (« Send Email Hook ») : Supabase Auth n'envoie plus ses
// courriels de connexion lui-même, il appelle l'application, qui envoie un courriel AUX COULEURS DE LA COMMUNAUTÉ
// (décision 6). Ce fichier : vérifier que l'appel vient bien de Supabase, et lire ce qu'il envoie.
//
// La signature suit la norme « Standard Webhooks » (celle de Supabase) : en-têtes webhook-id, webhook-timestamp et
// webhook-signature (« v1,<base64> », plusieurs possibles) ; HMAC-SHA256 de « id.timestamp.corps » avec le secret
// (« v1,whsec_<base64> »). Sans dépendance (règle 20) : l'API Web Crypto suffit.

// Ce paquet n'a pas les types du DOM : le peu dont on a besoin de Web Crypto et de base64
type WebCrypto = {
  subtle: {
    importKey(
      format: "raw",
      cle: Uint8Array,
      algorithme: { name: "HMAC"; hash: "SHA-256" },
      extractible: false,
      usages: ["sign"],
    ): Promise<unknown>;
    sign(algorithme: "HMAC", cle: unknown, donnees: Uint8Array): Promise<ArrayBuffer>;
  };
};
const globals = globalThis as unknown as {
  crypto: WebCrypto;
  atob(texte: string): string;
  btoa(texte: string): string;
  TextEncoder: new () => { encode(texte: string): Uint8Array };
};

// Un appel de plus de 5 minutes (ou dans le futur) est refusé : on ne rejoue pas un vieil appel intercepté
export const HOOK_TOLERANCE_SECONDS = 5 * 60;

function base64EnOctets(texte: string): Uint8Array {
  const binaire = globals.atob(texte);
  return Uint8Array.from(binaire, (c) => c.charCodeAt(0));
}
function octetsEnBase64(octets: Uint8Array): string {
  return globals.btoa(String.fromCharCode(...octets));
}
// Comparaison en temps constant (pour la longueur donnée) : le temps de réponse ne dit pas combien de caractères sont justes
function egaux(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export async function verifyHookSignature(entree: {
  secret: string;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  body: string;
  nowSeconds?: number;
}): Promise<boolean> {
  const { secret, id, timestamp, signature, body } = entree;
  if (!id || !timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) return false;
  const maintenant = entree.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(maintenant - Number(timestamp)) > HOOK_TOLERANCE_SECONDS) return false;

  const brut = secret.replace(/^v1,/, "").replace(/^whsec_/, "");
  let cle: Uint8Array;
  try {
    cle = base64EnOctets(brut);
  } catch {
    return false;
  }
  if (cle.length === 0) return false;
  const cleHmac = await globals.crypto.subtle.importKey(
    "raw",
    cle,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signe = await globals.crypto.subtle.sign(
    "HMAC",
    cleHmac,
    new globals.TextEncoder().encode(`${id}.${timestamp}.${body}`),
  );
  const attendue = octetsEnBase64(new Uint8Array(signe));
  return signature
    .split(" ")
    .map((s) => s.split(","))
    .some(
      ([version, valeur]) => version === "v1" && valeur !== undefined && egaux(valeur, attendue),
    );
}

// Ce que Supabase Auth envoie, réduit à ce dont on a besoin (le reste est ignoré)
export const sendEmailHookSchema = z.object({
  user: z.object({ email: z.email() }),
  email_data: z.object({
    token: z.string().regex(/^\d{6}$/),
    token_hash: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
    redirect_to: z.string(),
    email_action_type: z.string(),
  }),
});
export type SendEmailHookPayload = z.infer<typeof sendEmailHookSchema>;

// Les seuls courriels que l'application envoie par ce crochet : la connexion par code (V02-07). Les autres (création de
// compte, mot de passe oublié, changement d'adresse) ne servent pas : refusés plutôt qu'envoyés au hasard.
export const HOOK_EMAIL_TYPES = ["magiclink", "email"] as const;
