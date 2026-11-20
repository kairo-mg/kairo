import { getPublicStorageUrl, type Community } from "@kairo/core";
import { resolveLocale } from "@kairo/i18n";
import { getTranslations } from "next-intl/server";
import { echapperHtml, type Courriel } from "../email";

// V02-15 · Le courriel de connexion par code (V02-07), AUX COULEURS DE LA COMMUNAUTÉ : son nom, sa couleur principale,
// son logo (décision 6). Sans communauté reconnue : un courriel neutre, sans nom ni lien.
// Un courriel n'est pas un composant de l'application : les règles 10 et 14 ne s'y appliquent pas (style en ligne
// permis), mais tout ce qui vient d'une église vient de la BASE (nom, couleur validée #rrggbb, chemin du logo), et chaque
// valeur est échappée.
// Le texte brut garde le code à 6 chiffres et le lien : les lecteurs de courriels sans HTML (et nos tests) les lisent.
const COULEUR_NEUTRE = "#1d1d1f";

export async function courrielDeConnexion(entree: {
  communaute: Community | null;
  code: string;
  lien: string | null;
}): Promise<Omit<Courriel, "to">> {
  const { communaute, code, lien } = entree;
  const t = await getTranslations({
    locale: resolveLocale(communaute?.defaultLocale),
    namespace: "auth.courrielConnexion",
  });
  const eglise = communaute?.name ?? null;
  const couleur = communaute?.primaryColor ?? COULEUR_NEUTRE;
  const logo = communaute?.logoPath ? getPublicStorageUrl("branding", communaute.logoPath) : null;

  const lignes = {
    sujet: eglise ? t("sujet", { eglise }) : t("sujetNeutre"),
    bonjour: t("bonjour"),
    code: eglise ? t("code", { eglise }) : t("codeNeutre"),
    validite: t("validite"),
    lien: t("lien"),
    bouton: t("bouton"),
    ignorer: t("ignorer"),
  };

  const text = [
    lignes.bonjour,
    lignes.code,
    code,
    lignes.validite,
    ...(lien ? [`${lignes.lien} ${lien}`] : []),
    lignes.ignorer,
  ].join("\n\n");

  const html = [
    `<div style="font-family: Arial, Helvetica, sans-serif; color: #1d1d1f; line-height: 1.5; max-width: 480px">`,
    logo
      ? `<img src="${echapperHtml(logo)}" alt="${echapperHtml(eglise ?? "")}" width="56" height="56" style="border-radius: 12px">`
      : "",
    eglise
      ? `<p style="font-size: 18px; font-weight: bold; color: ${couleur}">${echapperHtml(eglise)}</p>`
      : "",
    `<p>${echapperHtml(lignes.bonjour)}</p>`,
    `<p>${echapperHtml(lignes.code)}</p>`,
    `<p style="font-size: 28px; font-weight: bold; letter-spacing: 6px">${echapperHtml(code)}</p>`,
    `<p>${echapperHtml(lignes.validite)}</p>`,
    lien
      ? `<p>${echapperHtml(lignes.lien)}</p><p><a href="${echapperHtml(lien)}" style="display: inline-block; background: ${couleur}; color: #ffffff; padding: 12px 20px; border-radius: 12px; text-decoration: none; font-weight: bold">${echapperHtml(lignes.bouton)}</a></p>`
      : "",
    `<p style="color: #6d6e71; font-size: 13px">${echapperHtml(lignes.ignorer)}</p>`,
    `</div>`,
  ].join("");

  return { subject: lignes.sujet, text, html };
}
