// V02-16 · Déconnexion après inactivité dans l'administration (cahier 6.6) : un ordinateur resté ouvert au bureau de
// l'église ne doit pas laisser les fiches à la vue de tous. Après 25 minutes sans activité, un avertissement (« Rester
// connecté ») ; après 30 minutes, la déconnexion. L'activité est partagée entre les onglets (stockage du navigateur).
export const INACTIVITE_MS = 30 * 60_000;
export const AVERTISSEMENT_MS = 5 * 60_000;
// La dernière activité, partagée entre les onglets de l'administration
export const CLE_ACTIVITE = "kairo-admin-activite";

export type EtatInactivite = "actif" | "avertir" | "deconnecter";

export function etatInactivite(derniereActivite: number, maintenant: number): EtatInactivite {
  const ecoule = maintenant - derniereActivite;
  if (ecoule >= INACTIVITE_MS) return "deconnecter";
  if (ecoule >= INACTIVITE_MS - AVERTISSEMENT_MS) return "avertir";
  return "actif";
}
