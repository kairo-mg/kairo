import { appIconSvg, getPublicStorageUrl, hexColorSchema, readableForeground } from "@kairo/core";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import { getCurrentCommunity } from "../../../lib/community";

// V06-17 · L'icône de l'application installée (écran d'accueil du téléphone, notifications) : le LOGO DE L'ÉGLISE, centré
// sur la couleur de fond de son thème, en PNG carré. Jamais le logo de Kaïro (marque blanche, décision 5).
//   /icone/96 (petite icône des notifications), /icone/180 (iPhone), /icone/192 et /icone/512 (Android, manifeste).
// Ce n'est pas un composant de la page : c'est une image fabriquée par next/og, qui demande ses mises en forme en ligne
// (fichier .ts, hors du contrôle des composants). Les couleurs viennent de la base (le thème de la communauté).
// Depuis le 23 décembre 2026 (proposition C, validée par Melki) : le logo en relief sur un dégradé de la couleur
// principale, avec un reflet de verre dessiné dans l'image (le dessin : appIconSvg, packages/core/src/icone-app.ts).
// Sans couleur principale : l'ancien rendu, le logo à 70 % sur le fond uni du thème (ou blanc).
const TAILLES = new Set(["96", "180", "192", "512"]);
const TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
const POIDS_MAX = 2 * 1024 * 1024;

// Le logo est lu ici, sur le serveur, à l'adresse du stockage de la cellule (jamais une adresse venue de la requête),
// puis donné à l'image en données : next/og refuse les adresses internes (protection SSRF), dont la base locale.
// Une image trop lourde ou d'un autre type est ignorée (l'initiale la remplace).
async function logoEnDonnees(adresse: string): Promise<string | null> {
  try {
    const reponse = await fetch(adresse, { signal: AbortSignal.timeout(3000) });
    const type = reponse.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (!reponse.ok || !TYPES.has(type)) return null;
    const octets = await reponse.arrayBuffer();
    if (octets.byteLength > POIDS_MAX) return null;
    return `data:${type};base64,${Buffer.from(octets).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET(_requete: Request, { params }: { params: Promise<{ taille: string }> }) {
  const { taille } = await params;
  if (!TAILLES.has(taille)) return new Response(null, { status: 404 });
  const cote = Number(taille);
  const community = await getCurrentCommunity();
  const couleur = (valeur: unknown) => {
    const lu = hexColorSchema.safeParse(valeur);
    return lu.success ? lu.data : undefined;
  };
  const fond = couleur(community?.theme.surface) ?? "white";
  const principale = couleur(community?.primaryColor);
  const logo = community?.logoPath
    ? await logoEnDonnees(getPublicStorageUrl("branding", community.logoPath))
    : null;
  // Le dessin en SVG, rendu tel quel par next/og (qui garde ses dégradés et ses filtres)
  const dessin = appIconSvg({
    size: cote,
    primary: principale ?? null,
    logo,
    glassEdge: taille === "180",
  });
  // Sans logo : l'initiale de l'église, lisible sur le dégradé (blanc ou noir selon le contraste), sinon dans sa couleur
  const initiale = createElement(
    "span",
    {
      style: {
        color: dessin && principale ? readableForeground(principale) : (principale ?? "black"),
        fontSize: Math.round(cote * 0.5),
        fontWeight: 700,
      },
    },
    (community?.name ?? "").trim().charAt(0).toUpperCase(),
  );
  const imageLogo = (largeur: number) =>
    createElement("img", {
      src: logo,
      alt: "",
      width: largeur,
      height: largeur,
      style: { objectFit: "contain" },
    });
  const contenu = dessin
    ? [
        createElement("img", {
          key: "dessin",
          src: `data:image/svg+xml;base64,${Buffer.from(dessin).toString("base64")}`,
          alt: "",
          width: cote,
          height: cote,
          style: { position: "absolute", top: 0, left: 0 },
        }),
        ...(logo
          ? []
          : [createElement("span", { key: "initiale", style: { display: "flex" } }, initiale)]),
      ]
    : logo
      ? imageLogo(Math.round(cote * 0.7))
      : initiale;
  return new ImageResponse(
    createElement(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: fond,
        },
      },
      contenu,
    ),
    {
      width: cote,
      height: cote,
      headers: { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" },
    },
  );
}
