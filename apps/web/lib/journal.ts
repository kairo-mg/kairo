// Le journal des actions du serveur (connexion, invitations, activation) : un événement, le code d'erreur de
// Supabase, le statut HTTP, l'ÉTAPE où l'erreur est arrivée et son message NETTOYÉ.
// JAMAIS de courriel, de mot de passe, de jeton ni de clé : le message est nettoyé avant d'être écrit (masquerSecrets),
// et le code de l'application ne passe jamais un mot de passe à ce journal.
// Le statut distingue les pannes qui n'ont pas de code : 401 (clé refusée par Supabase, par exemple une clé secrète
// fausse dans Vercel), 0 ou absent (réseau), 5xx (Supabase en panne).
type ErreurJournalisable =
  | {
      code?: string | undefined;
      status?: number | undefined;
      message?: string | undefined;
      etape?: string | undefined;
    }
  | null
  | undefined;

type Ligne = { evenement: string; code: string; status?: number; etape?: string; message?: string };

const LONGUEUR_MAX = 200;

// Ce qui ne doit jamais sortir d'un message d'erreur : courriels, clés Supabase, jetons JWT, et toute longue suite de
// lettres et de chiffres (jeton d'invitation, empreinte, identifiant). Le reste du texte suffit à comprendre.
export function masquerSecrets(texte: string): string {
  return texte
    .replace(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+/g, "[courriel]")
    .replace(/\bsb_(?:secret|publishable)_\S*/g, "[clé]")
    .replace(/\beyJ[\w-]*\.[\w-]*\.?[\w-]*/g, "[jeton]")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[masqué]")
    .slice(0, LONGUEUR_MAX);
}

export function journaliser(evenement: string, erreur?: ErreurJournalisable | string): void {
  const lue = typeof erreur === "string" ? { code: erreur } : (erreur ?? {});
  const ligne: Ligne = { evenement, code: lue.code ?? "inconnu" };
  if (typeof lue.status === "number") ligne.status = lue.status;
  if (typeof lue.etape === "string") ligne.etape = lue.etape;
  if (typeof lue.message === "string" && lue.message !== "")
    ligne.message = masquerSecrets(lue.message);
  console.warn(JSON.stringify(ligne));
}

// Une erreur RENVOYÉE par Supabase (AuthError, PostgrestError), à une étape donnée. Ses champs sont lus un par un : le
// « message » d'une Error n'est pas copié par { ...erreur } (propriété non énumérable).
export function journaliserErreur(
  evenement: string,
  erreur: { code?: string | undefined; status?: number | undefined; message?: string | undefined },
  etape: string,
): void {
  journaliser(evenement, {
    code: erreur.code,
    status: erreur.status,
    message: erreur.message,
    etape,
  });
}

// Une exception attrapée : son nom (TypeError, TimeoutError…), son message nettoyé et l'étape
export function journaliserException(evenement: string, erreur: unknown, etape: string): void {
  const exception = erreur instanceof Error ? erreur : null;
  journaliser(evenement, {
    code: exception?.name ?? typeof erreur,
    message: exception?.message,
    etape,
  });
}
