import { originFromHost } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentCommunity } from "../../../../lib/community";
import { COOKIE_DEMANDE, DEMANDE_SECONDES, lirePagePublique } from "../../../../lib/printed-code";

// Décision 36 · « Je suis nouveau » depuis la page du QR imprimé : le code (revérifié : actif, de CETTE communauté) est
// gardé dans un cookie de 30 minutes, puis le parcours d'inscription s'ouvre en mode DEMANDE. Redirections relatives
// (V02-07) ; 303 : suivies par un GET. Un code faux : retour à /entree, qui dit de scanner le code de l'entrée.
function vers(chemin: string) {
  return new NextResponse(null, { status: 303, headers: { Location: chemin } });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const [{ code }, communaute] = await Promise.all([params, getCurrentCommunity()]);
  const page = communaute ? await lirePagePublique(communaute.id, code) : null;
  if (page === null) return vers("/entree?raison=scan");
  const reponse = vers("/inscription");
  reponse.cookies.set(COOKIE_DEMANDE, page.code, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: originFromHost(request.headers.get("host"))?.startsWith("https://") ?? true,
    maxAge: DEMANDE_SECONDES,
  });
  return reponse;
}
