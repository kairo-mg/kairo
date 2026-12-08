import type { FormatLocale, Messages } from "@kairo/i18n";

// Les clés de traduction sont TYPÉES d'après fr.json : t("neutre.adresseInconnue.titre") compile, t("neutre.nimporte")
// ne compile pas. Une faute de frappe dans une clé se voit donc à l'écriture, pas en production.
declare module "next-intl" {
  interface AppConfig {
    // Lot V1b : la langue de l'église, avec la région du téléphone pour les heures et les dates (« fr-CA »)
    Locale: FormatLocale;
    Messages: Messages;
  }
}
