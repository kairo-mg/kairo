import { z } from "zod";

// Même règle que la contrainte SQL de kairo.community_domains.host (migration du plan de contrôle) :
// en minuscules, lettres, chiffres, points et tirets, sans port. Si les deux règles divergeaient, un hôte
// accepté ici pourrait être inconnu de la base, ou l'inverse.
const HOST_RE = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;
const MAX_HOST_LENGTH = 253; // longueur maximale d'un nom de domaine

// On accepte ":3000" à la fin (l'en-tête host contient le port en local), jamais autre chose
const PORT_RE = /:\d{1,5}$/;

// Seulement les 128 premiers caractères de la table ASCII
const NON_ASCII_RE = /[^\x00-\x7F]/;

// Transforme ce que le navigateur envoie dans l'en-tête host en nom de domaine propre, ou renvoie null.
//   "VDH.localhost:3000" -> "vdh.localhost"      "vdh.localhost." -> "vdh.localhost"
// Un hôte non ASCII donne null : les domaines accentués arrivent en punycode (xn--...), donc en ASCII.
// Le test ASCII se fait AVANT de passer en minuscules : certains caractères non ASCII (le signe Kelvin « K »)
// deviennent des lettres ASCII en minuscules, et se feraient passer pour un hôte valide.
export function normalizeHost(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 400 || NON_ASCII_RE.test(raw)) {
    return null;
  }
  const host = raw.trim().replace(PORT_RE, "").replace(/\.$/, "").toLowerCase();
  const parsed = hostSchema.safeParse(host);
  return parsed.success ? parsed.data : null;
}

export const hostSchema = z.string().max(MAX_HOST_LENGTH).regex(HOST_RE);

// Vrai seulement pour une adresse de développement : localhost, *.localhost, 127.0.0.1 (avec ou sans port).
// Sert à une seule chose : les cookies de session sont « Secure » (HTTPS) PARTOUT, sauf là (HTTP en local).
// Une adresse inconnue ou invalide n'est PAS locale : dans le doute, le cookie reste Secure.
export function isLocalHost(raw: unknown): boolean {
  const host = normalizeHost(raw);
  if (host === null) return false;
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
}

// L'origine (« https://vdh.kairo.app », « http://vdh.localhost:3000 ») à partir de l'en-tête host, pour construire un
// lien qui revient sur LA même communauté (lien du courriel de connexion, V02-07). Null si l'hôte est invalide.
// HTTPS partout, sauf en local. Le port n'est gardé qu'en local (en production, l'application est sur 443).
// Supabase Auth refuse de toute façon une adresse de retour absente de sa liste (additional_redirect_urls).
export function originFromHost(raw: unknown): string | null {
  const host = normalizeHost(raw);
  if (host === null || typeof raw !== "string") return null;
  if (!isLocalHost(raw)) return `https://${host}`;
  const port = /:(\d{1,5})$/.exec(raw.trim())?.[1];
  return port === undefined ? `http://${host}` : `http://${host}:${port}`;
}
