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

// Lot V1b (décision du 3 décembre 2026) · Les heures et les dates s'écrivent comme sur le TÉLÉPHONE de la personne :
// « 19 h 00 » au Québec, « 19:00 » en France. La LANGUE reste celle de l'église (voir plus haut) ; du navigateur
// (en-tête Accept-Language), on ne garde que la RÉGION, et seulement quand sa langue est celle de la page : un
// téléphone en anglais ne change rien à une page en français. Sans région utilisable : la langue seule (« fr »).
// L'en-tête vient du navigateur, donc de n'importe qui : il est borné, et seule une région de deux lettres passe.
export type FormatLocale = Locale | `${Locale}-${string}`;
export function formatLocale(
  locale: Locale,
  acceptLanguage: string | null | undefined,
): FormatLocale {
  if (!acceptLanguage) return locale;
  const choix = acceptLanguage
    .slice(0, 256)
    .split(",")
    .slice(0, 12)
    .map((partie, rang) => {
      const [etiquette = "", ...parametres] = partie.trim().split(";");
      const q = parametres.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const poids = q === undefined ? 1 : Number(q.slice(2));
      return { etiquette: etiquette.trim(), poids: Number.isFinite(poids) ? poids : 0, rang };
    })
    .filter((c) => c.poids > 0)
    .sort((a, b) => b.poids - a.poids || a.rang - b.rang);
  for (const { etiquette } of choix) {
    let lue: Intl.Locale;
    try {
      lue = new Intl.Locale(etiquette);
    } catch {
      continue;
    }
    if (lue.language !== locale) continue;
    if (lue.region !== undefined && /^[A-Z]{2}$/.test(lue.region)) return `${locale}-${lue.region}`;
  }
  return locale;
}
