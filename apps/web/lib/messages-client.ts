// Les textes envoyés aux composants client (NextIntlClientProvider) : tous, sauf « legal ». Les pages légales sont
// rendues par le serveur seulement ; leurs textes alourdiraient chaque page et parlent du Québec (décision 19).
export function sansTextesLegaux<T extends Record<string, unknown>>(messages: T): Omit<T, "legal"> {
  return Object.fromEntries(Object.entries(messages).filter(([cle]) => cle !== "legal")) as Omit<
    T,
    "legal"
  >;
}
