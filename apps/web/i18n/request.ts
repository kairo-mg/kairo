import { formatLocale, loadMessages, resolveLocale } from "@kairo/i18n";
import { getRequestConfig } from "next-intl/server";
import { headers } from "next/headers";
import { getCurrentCommunity } from "../lib/community";

// La configuration de next-intl pour CHAQUE requête : quelle langue, et quels textes.
//
// La langue vient de l'ÉGLISE (de sa communauté), pas de l'adresse et pas du navigateur : pas de préfixe /fr dans les
// adresses, et pas de négociation avec l'en-tête Accept-Language (un fidèle dont le téléphone est en anglais verrait
// l'église dans une langue qu'elle n'a pas choisie). Plus tard s'ajouteront la langue de l'église (V03) puis la
// préférence de la personne (V06-26).
//
// resolveLocale ne renvoie qu'une langue ACTIVE (traduction complète) : une communauté configurée en anglais alors que
// en.json est vide reste en français, avec lang="fr". Jamais de français affiché sous une étiquette « anglais ».
//
// Lot V1b (décision du 3 décembre 2026) : les heures et les dates suivent la RÉGION du téléphone (« fr-CA » écrit
// « 19 h 00 », « fr-FR » écrit « 19:00 »), jamais sa langue (formatLocale, packages/i18n). La locale de next-intl porte
// cette région ; les textes restent ceux de la langue de l'église.
//
// Ce fichier lit l'en-tête de la requête (par getCurrentCommunity) : les pages qui l'utilisent sont donc dynamiques.
export default getRequestConfig(async () => {
  const community = await getCurrentCommunity();
  const locale = resolveLocale(community?.defaultLocale);

  const messages = loadMessages(locale, (cle) => {
    // Ne devrait jamais arriver pour une langue active (un test l'exige) : on le dit, sans afficher la clé brute
    console.warn(JSON.stringify({ evenement: "i18n.cle_manquante", langue: locale, cle }));
  });

  return { locale: formatLocale(locale, (await headers()).get("accept-language")), messages };
});
