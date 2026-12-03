// Traductions : messages/fr.json (la référence), messages/en.json et messages/es.json (structure prête, vide).
export {
  ACTIVE_LOCALES,
  DEFAULT_LOCALE,
  LOCALES,
  formatLocale,
  isActiveLocale,
  isLocale,
  resolveLocale,
} from "./locales";
export type { FormatLocale, Locale } from "./locales";
export { completeMessages, loadMessages, messageFiles, messageKeys } from "./messages";
export type { Messages } from "./messages";
