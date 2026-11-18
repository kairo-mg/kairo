import { z } from "zod";
import { loginEmailSchema } from "./schemas/auth";
import type { AppRole } from "./schemas/roles";

// V02-09 · Invitations des responsables : le jeton, son empreinte, et le formulaire.
//
// Le jeton : 32 octets aléatoires (256 bits), écrits en base64url (43 caractères) dans le lien du courriel. Il n'est
// JAMAIS stocké : la base ne garde que son empreinte SHA-256 (invitations.token_hash). Web Crypto (standard, présent
// dans Node et le navigateur) : aucune dépendance.

type WebCrypto = {
  getRandomValues<T extends Uint8Array>(tableau: T): T;
  subtle: { digest(algorithme: string, donnees: Uint8Array): Promise<ArrayBuffer> };
};
const webCrypto = (globalThis as unknown as { crypto: WebCrypto }).crypto;
// Ce paquet n'a ni les types du DOM ni ceux de Node (il doit tourner partout) : on déclare le peu dont on a besoin
const encodeur = new (
  globalThis as unknown as { TextEncoder: new () => { encode(s: string): Uint8Array } }
).TextEncoder();

const versBase64url = (octets: Uint8Array) => {
  let binaire = "";
  for (const octet of octets) binaire += String.fromCharCode(octet);
  return (globalThis as unknown as { btoa(s: string): string })
    .btoa(binaire)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
};

export const invitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export function generateInvitationToken(): string {
  return versBase64url(webCrypto.getRandomValues(new Uint8Array(32)));
}

// L'empreinte SHA-256, en hexadécimal (64 caractères), comme la contrainte de invitations.token_hash
export async function hashInvitationToken(jeton: string): Promise<string> {
  const empreinte = await webCrypto.subtle.digest("SHA-256", encodeur.encode(jeton));
  return [...new Uint8Array(empreinte)]
    .map((octet) => octet.toString(16).padStart(2, "0"))
    .join("");
}

// Les rôles qu'un super admin peut donner par invitation au pilote. Jamais un rôle sensible (décision 21 : pastor,
// treasurer, tribe_leader passent par le pasteur principal, V02-14). Le responsable de département a besoin d'un
// département : il arrive avec les départements (0.3.0). La base le vérifie aussi (create_invitation).
export const INVITABLE_ROLES = [
  "welcome",
  "media",
  "super_admin",
] as const satisfies readonly AppRole[];

const nomSchema = z.string().trim().min(1).max(100);

export const invitationFormSchema = z.object({
  email: loginEmailSchema,
  firstName: nomSchema,
  lastName: nomSchema,
  role: z.enum(INVITABLE_ROLES),
});

export type InvitationForm = z.infer<typeof invitationFormSchema>;
