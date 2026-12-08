import {
  isUsableQrSecret,
  verifyEntryCookie,
  verifyRegistrationCookie,
  type QrScope,
} from "@kairo/core";

// V03-01 · La clé des jetons du QR tournant et du cookie d'entrée (QR_SIGNING_SECRET, serveur seulement). Absente ou trop
// courte : null, et l'entrée par QR est fermée (fermé par défaut).
export function getQrSecret(): string | null {
  const secret = process.env.QR_SIGNING_SECRET;
  return isUsableQrSecret(secret) ? secret : null;
}

// Le cookie d'entrée, posé par un scan valide : HttpOnly, 20 minutes (ENTRY_COOKIE_SECONDS)
export const COOKIE_ENTREE = "kairo-entree";

// L'église du cookie d'entrée, s'il est valable (signé, pas expiré) POUR CETTE communauté ; sinon null.
export async function lireEntree(
  valeur: string | undefined,
  communauteId: string,
): Promise<QrScope | null> {
  const secret = getQrSecret();
  if (secret === null) return null;
  const entree = await verifyEntryCookie(secret, valeur, Date.now());
  return entree !== null && entree.community === communauteId ? entree : null;
}

// Après une inscription, le cookie d'entrée est REMPLACÉ par cette marque (un scan, une inscription). Elle n'est jamais
// un cookie valable (lireEntree la refuse : pas de signature) ; elle garde seulement la page /inscription ouverte pour
// afficher la fin du parcours (l'action rafraîchit la page quand elle change un cookie).
export const ENTREE_UTILISEE = "utilisee";
export const ENTREE_UTILISEE_SECONDES = 10 * 60;

// Créé uniquement à l'ouverture du formulaire avec une entrée encore valable. Il conserve l'heure du scan initial.
export const COOKIE_INSCRIPTION = "kairo-inscription";
export async function readRegistrationEntry(
  entry: string | undefined,
  continuation: string | undefined,
  community: string,
): Promise<QrScope | null> {
  if (entry === ENTREE_UTILISEE) return null;
  const fresh = await lireEntree(entry, community);
  if (fresh) return fresh;
  const secret = getQrSecret();
  if (!secret) return null;
  const scope = await verifyRegistrationCookie(secret, continuation, Date.now());
  return scope?.community === community ? scope : null;
}
