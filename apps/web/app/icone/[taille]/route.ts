import { getPublicStorageUrl, hexColorSchema } from "@kairo/core";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import { getCurrentCommunity } from "../../../lib/community";

// V06-17 · L'icône de l'application installée (écran d'accueil du téléphone, notifications) : le LOGO DE L'ÉGLISE, centré
// sur la couleur de fond de son thème, en PNG carré. Jamais le logo de Kaïro (marque blanche, décision 5).
//   /icone/96 (petite icône des notifications), /icone/180 (iPhone), /icone/192 et /icone/512 (Android, manifeste).
// Ce n'est pas un composant de la page : c'est une image fabriquée par next/og, qui demande ses mises en forme en ligne
// (fichier .ts, hors du contrôle des composants). Les couleurs viennent de la base (le thème de la communauté) ; sans
// thème, le blanc. Le logo occupe 70 % du carré : il reste entier quand le téléphone arrondit ou découpe l'icône
// (« maskable » : zone sûre de 80 %).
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
  const principale = couleur(community?.primaryColor) ?? "black";
  const logo = community?.logoPath
    ? await logoEnDonnees(getPublicStorageUrl("branding", community.logoPath))
    : null;
  const contenu = logo
    ? createElement("img", {
        src: logo,
        alt: "",
        width: Math.round(cote * 0.7),
        height: Math.round(cote * 0.7),
        style: { objectFit: "contain" },
      })
    : // Sans logo : l'initiale de l'église, dans sa couleur
      createElement(
        "span",
        { style: { color: principale, fontSize: Math.round(cote * 0.5), fontWeight: 700 } },
        (community?.name ?? "").trim().charAt(0).toUpperCase(),
      );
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
