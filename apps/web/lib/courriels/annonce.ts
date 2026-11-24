import { resolveLocale } from "@kairo/i18n";
import { getTranslations } from "next-intl/server";
import { echapperHtml, type Courriel } from "../email";

// V06-07 · Le courriel d'un message de l'église (annonce), pour une personne qui l'a accepté (V06-08). Comme les autres
// courriels : un courriel n'est pas un composant (règles 10 et 14), et chaque valeur venue de la base est échappée.
// LCAP : chaque courriel dit pourquoi la personne le reçoit et porte un lien de désabonnement qui marche sans connexion,
// plus les en-têtes List-Unsubscribe (désabonnement en un clic depuis la messagerie, RFC 8058).
export async function courrielAnnonce(entree: {
  origine: string;
  email: string;
  prenom: string;
  eglise: string;
  langue: string | null;
  titre: string;
  texte: string;
  jeton: string;
}): Promise<Courriel> {
  const t = await getTranslations({
    locale: resolveLocale(entree.langue ?? undefined),
    namespace: "admin.messages.courriel",
  });
  const jeton = encodeURIComponent(entree.jeton);
  const lien = `${entree.origine}/desabonnement?t=${jeton}`;
  const unClic = `${entree.origine}/api/desabonnement?t=${jeton}`;
  const paragraphes = entree.texte
    .replaceAll("\r\n", "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  const bonjour = t("bonjour", { prenom: entree.prenom });
  const signature = t("signature", { eglise: entree.eglise });
  const pourquoi = t("pourquoi", { eglise: entree.eglise });
  const desabonner = t("desabonner");
  return {
    to: entree.email,
    subject: entree.titre,
    text: [bonjour, ...paragraphes, signature, `${pourquoi}\n${desabonner} : ${lien}`].join("\n\n"),
    html: [
      `<p>${echapperHtml(bonjour)}</p>`,
      ...paragraphes.map((p) => `<p>${echapperHtml(p).replaceAll("\n", "<br>")}</p>`),
      `<p>${echapperHtml(signature)}</p>`,
      `<hr><p><small>${echapperHtml(pourquoi)} <a href="${echapperHtml(lien)}">${echapperHtml(desabonner)}</a></small></p>`,
    ].join(""),
    headers: {
      "List-Unsubscribe": `<${unClic}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
