// ---------------------------------------------------------------------------
// Les langues de Kaïro. UNE SEULE liste, ici : le code (Zod, dans packages/core) l'importe, et un test vérifie qu'elle
// concorde avec les contraintes SQL de la base (communities.default_locale, churches.locale).
//
// Deux notions à ne pas confondre :
//   - les langues PRÉVUES (LOCALES) : la structure existe (messages/en.json, messages/es.json), même vide ;
//   - les langues ACTIVES (ACTIVE_LOCALES) : celles dont la traduction est COMPLÈTE, donc les seules qu'on affiche.
//
// Pourquoi les séparer : une église configurée en anglais, alors que en.json est vide, afficherait du français avec
// lang="en" : un lecteur d'écran lirait du français avec une voix anglaise. On préfère afficher du français ET le dire
// (lang="fr"). Une langue devient active quand son fichier contient TOUTES les clés du français : un test l'exige.
// ---------------------------------------------------------------------------

export const LOCALES = ["fr", "en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

// À ajouter ici une langue seulement quand sa traduction est complète (le test de parité le vérifie)
export const ACTIVE_LOCALES: readonly Locale[] = ["fr"];

// La langue de la plateforme quand rien d'autre n'est connu (page neutre, adresse inconnue, panne)
export const DEFAULT_LOCALE: Locale = "fr";

// Une valeur venue de la base est-elle EXACTEMENT une langue prévue ? « FR », « fr-CA », « ../x », « __proto__ » : non.
// On compare à une liste de textes (jamais à une clé d'objet), donc rien ne peut se faire passer pour une langue.
export function isLocale(valeur: unknown): valeur is Locale {
  return typeof valeur === "string" && (LOCALES as readonly string[]).includes(valeur);
}

export function isActiveLocale(valeur: unknown): valeur is Locale {
  return isLocale(valeur) && ACTIVE_LOCALES.includes(valeur);
}

// La langue à AFFICHER : la langue souhaitée si elle est active, sinon celle de la plateforme.
export function resolveLocale(souhaitee: unknown): Locale {
  return isActiveLocale(souhaitee) ? souhaitee : DEFAULT_LOCALE;
}
