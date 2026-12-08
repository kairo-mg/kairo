import { z } from "zod";

// Décision 36 · Le code du QR IMPRIMÉ de l'église : 22 caractères aléatoires (132 bits, base64url), impossible à
// deviner. Il est public (affiche, bulletin) : il n'ouvre ni compte ni présence, seulement une page publique et une
// DEMANDE d'inscription que l'accueil valide.
export const PRINTED_CODE_LENGTH = 22;
export const printedCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
type Aleatoire = { getRandomValues<T extends Uint8Array>(tableau: T): T };
const aleatoire = (globalThis as unknown as { crypto: Aleatoire }).crypto;

// 64 divise 256 : chaque caractère est uniforme (22 × 6 = 132 bits)
export function generatePrintedCode(): string {
  let code = "";
  for (const o of aleatoire.getRandomValues(new Uint8Array(PRINTED_CODE_LENGTH)))
    code += ALPHABET[o % 64];
  return code;
}

// L'accueil valide ou refuse une demande : l'identifiant désigne la demande, la base vérifie les droits
export const registrationRequestReviewSchema = z.object({
  requestId: z.uuid(),
  decision: z.enum(["valider", "refuser"]),
});
