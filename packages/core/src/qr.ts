// V03-01 · Le QR tournant de l'église (décision 19) : le jeton change toutes les 30 secondes. C'est un HMAC de
// (communauté, église, fenêtre de 30 s) avec une clé secrète du serveur (QR_SIGNING_SECRET) : il n'est JAMAIS stocké,
// on le recalcule pour le vérifier. On accepte la fenêtre courante et la précédente : un QR de plus d'une minute est
// refusé (une photo partagée ne sert plus à rien).
// Un scan valide pose un cookie d'ENTRÉE signé, valable 20 minutes, qui ouvre l'inscription (V03-02).
// Sans dépendance : l'API Web Crypto (HMAC-SHA256), comparaisons en temps constant.

export const QR_WINDOW_SECONDS = 30;
export const ENTRY_COOKIE_SECONDS = 20 * 60;
export const REGISTRATION_COOKIE_SECONDS = 60 * 60;
// Une clé trop courte se devine : 32 caractères au moins, sinon tout est refusé (fermé par défaut)
export const QR_SECRET_MIN_LENGTH = 32;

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
const g = globalThis as unknown as {
  crypto: WebCrypto;
  btoa(texte: string): string;
  TextEncoder: new () => { encode(texte: string): Uint8Array };
};

export type QrScope = { community: string; slug: string; service?: string; scannedAt?: number };

export function qrWindow(nowMs: number): number {
  return Math.floor(nowMs / 1000 / QR_WINDOW_SECONDS);
}

export function isUsableQrSecret(secret: string | undefined | null): secret is string {
  return typeof secret === "string" && secret.length >= QR_SECRET_MIN_LENGTH;
}

async function hmac(secret: string, message: string): Promise<string> {
  const encodeur = new g.TextEncoder();
  const cle = await g.crypto.subtle.importKey(
    "raw",
    encodeur.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signe = new Uint8Array(await g.crypto.subtle.sign("HMAC", cle, encodeur.encode(message)));
  // base64url, sans remplissage
  return g
    .btoa(String.fromCharCode(...signe))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function egaux(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

// Le jeton d'une fenêtre : 32 caractères base64url (192 bits)
export async function qrToken(secret: string, scope: QrScope, window: number): Promise<string> {
  return (
    await hmac(
      secret,
      scope.service
        ? `qr-service:${scope.community}:${scope.slug}:${scope.service}:${window}`
        : `qr:${scope.community}:${scope.slug}:${window}`,
    )
  ).slice(0, 32);
}

export async function verifyQrToken(
  secret: string,
  scope: QrScope,
  token: string | null | undefined,
  nowMs: number,
): Promise<boolean> {
  if (
    !isUsableQrSecret(secret) ||
    typeof token !== "string" ||
    !/^[A-Za-z0-9_-]{32}$/.test(token)
  ) {
    return false;
  }
  const courante = qrWindow(nowMs);
  // Les deux fenêtres sont toujours calculées : le temps de réponse ne dit pas laquelle était la bonne
  const [actuel, precedent] = await Promise.all([
    qrToken(secret, scope, courante),
    qrToken(secret, scope, courante - 1),
  ]);
  return egaux(token, actuel) || egaux(token, precedent);
}

// Le cookie d'entrée : « communauté.slug.expiration.signature »
async function signScopeCookie(
  secret: string,
  scope: QrScope,
  nowMs: number,
  purpose: "entree" | "inscription",
  duration: number,
): Promise<string> {
  const expiration = Math.floor(nowMs / 1000) + duration;
  const charge = scope.service
    ? `${scope.community}.${scope.slug}.${scope.service}.${Math.floor((scope.scannedAt ?? nowMs) / 1000)}.${expiration}`
    : `${scope.community}.${scope.slug}.${expiration}`;
  return `${charge}.${await hmac(secret, `${purpose}:${charge}`)}`;
}

async function verifyScopeCookie(
  secret: string,
  value: string | null | undefined,
  nowMs: number,
  purpose: "entree" | "inscription",
): Promise<QrScope | null> {
  if (!isUsableQrSecret(secret) || typeof value !== "string") return null;
  const morceaux = value.split(".");
  if (morceaux.length === 6) {
    const [community, slug, service, scanned, expiration, signature] = morceaux as [
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(service) ||
      !/^\d{1,12}$/.test(scanned) ||
      !/^\d{1,12}$/.test(expiration) ||
      Number(expiration) * 1000 <= nowMs ||
      Number(scanned) * 1000 > nowMs
    )
      return null;
    const expected = await hmac(
      secret,
      `${purpose}:${community}.${slug}.${service}.${scanned}.${expiration}`,
    );
    return egaux(signature, expected)
      ? { community, slug, service, scannedAt: Number(scanned) * 1000 }
      : null;
  }
  if (morceaux.length !== 4) return null;
  const [community, slug, expiration, signature] = morceaux as [string, string, string, string];
  if (!/^\d{1,12}$/.test(expiration) || Number(expiration) * 1000 <= nowMs) return null;
  const attendue = await hmac(secret, `${purpose}:${community}.${slug}.${expiration}`);
  return egaux(signature, attendue) ? { community, slug } : null;
}

// Deux signatures distinctes : le droit de terminer une inscription ne renouvelle pas la preuve de présence.
export const signEntryCookie = (secret: string, scope: QrScope, now: number) =>
  signScopeCookie(secret, scope, now, "entree", ENTRY_COOKIE_SECONDS);
export const verifyEntryCookie = (secret: string, value: string | null | undefined, now: number) =>
  verifyScopeCookie(secret, value, now, "entree");
export const signRegistrationCookie = (secret: string, scope: QrScope, now: number) =>
  signScopeCookie(secret, scope, now, "inscription", REGISTRATION_COOKIE_SECONDS);
export const verifyRegistrationCookie = (
  secret: string,
  value: string | null | undefined,
  now: number,
) => verifyScopeCookie(secret, value, now, "inscription");

// Lot E1 · Le scanner de l'écran « Présence » (dans l'application) lit le QR de l'entrée. On n'ouvre QU'UNE entrée
// d'église (/c/<église>?t=<jeton>[&service=<culte>]), sur l'adresse de CETTE application : un faux QR collé sur
// l'affiche ne peut ni emmener ailleurs, ni glisser d'autres paramètres. Le jeton est vérifié ensuite par le serveur.
// Lot R6 · Le site lu dans le QR ne compte plus : seul le chemin est gardé, et il est ouvert ici (chemin relatif). Une
// affiche imprimée avant un changement de domaine, ou la préproduction servie à plusieurs adresses, marchent donc
// toujours. Pas de risque nouveau : le jeton est signé pour la communauté ET l'église (verifyQrToken), donc le QR d'une
// autre communauté est refusé par le serveur comme n'importe quel faux jeton.
// Rend le chemin à ouvrir (relatif), ou null.
export function adresseEntreeScannee(texte: string): string | null {
  // Un motif strict plutôt qu'un analyseur d'adresses : http(s), un nom de site simple (lettres, chiffres, points,
  // tirets, port en option), /c/<église>?t=<jeton>, puis &service=<culte> en option. Tout le reste (autre schéma,
  // identifiants « user@ », fragment, paramètres en plus ou répétés, « .. ») est refusé.
  const correspondance =
    /^https?:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::\d{1,5})?\/c\/([a-z0-9-]{1,80})\?t=([A-Za-z0-9_-]{1,200})(?:&service=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))?$/i.exec(
      texte.trim(),
    );
  if (correspondance === null) return null;
  const [, eglise, jeton, service] = correspondance;
  if (!/^[a-z0-9-]+$/.test(eglise!)) return null;
  return `/c/${eglise}?t=${jeton}${service ? `&service=${service}` : ""}`;
}
