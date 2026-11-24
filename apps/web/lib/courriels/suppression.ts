import { resolveLocale } from "@kairo/i18n";
import type { Community } from "@kairo/core";
import { getTranslations } from "next-intl/server";
import { echapperHtml, type Courriel } from "../email";

// V05-11 · La confirmation envoyée à la personne après la suppression de sa fiche (Loi 25). Envoyée à l'adresse lue
// AVANT la suppression ; elle ne contient ni identifiant ni lien. Comme les autres courriels : un courriel n'est pas un
// composant (règles 10 et 14), et chaque valeur venue de la base est échappée.
export async function courrielDeSuppression(entree: {
  communaute: Community | null;
  eglise: string;
}): Promise<Omit<Courriel, "to">> {
  const t = await getTranslations({
    locale: resolveLocale(entree.communaute?.defaultLocale),
    namespace: "fidele.courrielSuppression",
  });
  const lignes = [
    t("bonjour"),
    t("texte", { eglise: entree.eglise }),
    t("presences"),
    t("questions"),
  ];
  return {
    subject: t("sujet", { eglise: entree.eglise }),
    text: lignes.join("\n\n"),
    html: lignes.map((l) => `<p>${echapperHtml(l)}</p>`).join(""),
  };
}
