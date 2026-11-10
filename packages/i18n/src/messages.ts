import en from "../messages/en.json";
import es from "../messages/es.json";
import fr from "../messages/fr.json";
import { DEFAULT_LOCALE, type Locale } from "./locales";

// Les textes de l'interface. Le français est la référence : son contenu donne le TYPE des messages, donc une clé qui
// n'existe pas ne compile pas (voir apps/web/global.d.ts).
export type Messages = typeof fr;

// Table FIXE des fichiers. On n'écrit jamais import(`messages/${locale}.json`) : la langue vient de la base, et un
// chemin construit avec une valeur de la base est un risque (valeur piégée) et un piège pour l'empaqueteur.
const FICHIERS: Record<Locale, unknown> = { fr, en, es };

type Noeud = { [cle: string]: unknown };

const estNoeud = (valeur: unknown): valeur is Noeud =>
  typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);

// Des clés qui ne sont jamais des textes, et qui permettraient de polluer un objet
const CLES_INTERDITES = new Set(["__proto__", "constructor", "prototype"]);

// Les clés d'un arbre de messages, à plat : « neutre.adresseInconnue.titre »
export function messageKeys(arbre: unknown, prefixe = ""): string[] {
  if (!estNoeud(arbre)) return prefixe === "" ? [] : [prefixe];
  return Object.entries(arbre).flatMap(([cle, valeur]) =>
    messageKeys(valeur, prefixe === "" ? cle : `${prefixe}.${cle}`),
  );
}

// Complète `cible` avec les textes de `base` qui lui manquent (le français complète une langue incomplète).
// Renvoie un arbre neuf : les arbres reçus ne sont jamais modifiés. Un texte vide compte comme manquant.
export function completeMessages(
  base: unknown,
  cible: unknown,
  onMissing?: (cle: string) => void,
): unknown {
  const manquantes: string[] = [];
  const resultat = completer(base, cible, "", manquantes);
  for (const cle of manquantes) onMissing?.(cle);
  return resultat;
}

function completer(base: unknown, cible: unknown, chemin: string, manquantes: string[]): unknown {
  if (!estNoeud(base)) {
    if (cible === undefined || cible === null || cible === "") {
      manquantes.push(chemin);
      return base;
    }
    return cible;
  }
  const resultat: Noeud = {};
  for (const [cle, valeurBase] of Object.entries(base)) {
    if (CLES_INTERDITES.has(cle)) continue;
    const sousChemin = chemin === "" ? cle : `${chemin}.${cle}`;
    resultat[cle] = completer(
      valeurBase,
      estNoeud(cible) ? cible[cle] : undefined,
      sousChemin,
      manquantes,
    );
  }
  return resultat;
}

// Les messages d'une langue. Une clé absente de cette langue est remplacée par son texte français ET signalée
// (`onMissing`), jamais affichée sous la forme d'une clé brute. Pour le français, rien ne manque.
export function loadMessages(locale: Locale, onMissing?: (cle: string) => void): Messages {
  if (locale === DEFAULT_LOCALE) return fr;
  return completeMessages(fr, FICHIERS[locale], onMissing) as Messages;
}

// Pour les tests de parité : le contenu brut de chaque fichier de langue
export const messageFiles: Readonly<Record<Locale, unknown>> = FICHIERS;
