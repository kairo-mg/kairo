// Le journal des actions du serveur (connexion, invitations, activation) : un événement, le code d'erreur de
// Supabase et, s'il existe, le statut HTTP. JAMAIS de courriel, de nom, de jeton ni de message d'erreur (ils peuvent
// contenir des données personnelles) : seulement ce qui sert à diagnostiquer.
// Le statut distingue les pannes qui n'ont pas de code : 401 (clé refusée par Supabase, par exemple une clé secrète
// absente ou fausse dans Vercel), 0 ou absent (réseau), 5xx (Supabase en panne).
type ErreurJournalisable =
  { code?: string | undefined; status?: number | undefined } | null | undefined;

export function journaliser(evenement: string, erreur?: ErreurJournalisable | string): void {
  const { code, status } =
    typeof erreur === "string" ? { code: erreur, status: undefined } : (erreur ?? {});
  const ligne: { evenement: string; code: string; status?: number } = {
    evenement,
    code: code ?? "inconnu",
  };
  if (typeof status === "number") ligne.status = status;
  console.warn(JSON.stringify(ligne));
}
