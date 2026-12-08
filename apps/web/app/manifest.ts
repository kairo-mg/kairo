import { hexColorSchema } from "@kairo/core";
import type { MetadataRoute } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getCurrentCommunity } from "../lib/community";

// V06-17 · Le manifeste de l'application installable (décision 7) : AUX COULEURS DE L'ÉGLISE, avec son nom et son logo
// (marque blanche : le fidèle installe « Vases d'honneur », jamais « Kaïro »). Lu depuis l'adresse, comme chaque page :
// chaque communauté a le sien. Les couleurs viennent de la base (le thème) ; sans thème, le navigateur choisit.
// L'application s'ouvre sur l'accueil, sans barre d'adresse (« standalone »).
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const community = await getCurrentCommunity();
  const [t, langue] = await Promise.all([getTranslations("fidele.installer"), getLocale()]);
  const couleur = (valeur: unknown) => {
    const lu = hexColorSchema.safeParse(valeur);
    return lu.success ? lu.data : undefined;
  };
  const nom = community?.name ?? t("nomParDefaut");
  return {
    id: "/",
    name: nom,
    short_name: nom,
    description: t("description", { eglise: nom }),
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: langue,
    // La barre du téléphone et l'écran de lancement : le fond de la page (comme layout.tsx), jamais un bandeau coloré
    theme_color: couleur(community?.theme["surface-page"] ?? community?.theme.surface),
    background_color: couleur(community?.theme["surface-page"] ?? community?.theme.surface),
    icons: [
      { src: "/icone/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
