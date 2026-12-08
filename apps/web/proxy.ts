import { routeByHost } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { avecSession } from "./lib/supabase/proxy";
// Lot P1 · Le cache partagé de la recherche de communauté, branché avant la première recherche (Vercel seulement)
import "./lib/cache-partage";

// Depuis Next.js 16, « middleware » s'appelle « proxy » (fichier proxy.ts, exécuté sur Node.js).
// Il tourne AVANT chaque page et répond à une seule question : « à quelle communauté appartient cette adresse ? ».
//   - communauté active -> on laisse passer la requête ;
//   - adresse inconnue  -> page neutre « Adresse inconnue » (404) ;
//   - base en panne     -> page neutre 503. Jamais « Adresse inconnue » : une panne n'est pas une erreur de la personne.
//
// Il ne transmet aux pages AUCUNE information sur la communauté (ni en-tête, ni cookie) : un cookie est écrit par le
// client, et un en-tête interne n'est sûr que si le proxy passe sur toutes les routes. Les pages relisent la
// communauté depuis le même en-tête host (V01-10) ; la recherche est mise en cache.
// Seule exception : les cookies de SESSION rafraîchis (V02-01), écrits par Supabase Auth, pour la page et le navigateur.

const NOINDEX = "noindex, nofollow";

function neutre(
  request: NextRequest,
  path: string,
  status: number,
  extraHeaders: Record<string, string> = {},
) {
  const url = request.nextUrl.clone();
  url.pathname = path;
  url.search = "";
  const response = NextResponse.rewrite(url, { status });
  // Une réponse d'erreur ne doit jamais être gardée par un cache : « inconnu » aujourd'hui peut devenir
  // une communauté demain, et personne ne doit rester bloqué sur une ancienne réponse.
  response.headers.set("Cache-Control", "no-store");
  for (const [nom, valeur] of Object.entries(extraHeaders)) {
    response.headers.set(nom, valeur);
  }
  return response;
}

export async function proxy(request: NextRequest) {
  // Lot P3 (suite) · P3-06 · OPTIONS : aucune page ni route de l'application n'y répond (pas de CORS, aucun « export
  // function OPTIONS ») ; avant, Next rendait tout l'accueil (7 appels à la base) pour une réponse que personne ne lit.
  // Réponse immédiate, sans chercher la communauté ni la session.
  if (request.method === "OPTIONS") {
    return new NextResponse(null, {
      status: 204,
      headers: { Allow: "GET, HEAD, POST", "Cache-Control": "no-store", "X-Robots-Tag": NOINDEX },
    });
  }
  // Seul l'en-tête host compte. JAMAIS x-forwarded-host : le client peut l'écrire lui-même.
  const decision = await routeByHost(request.headers.get("host"), process.env);

  let response: NextResponse;
  if (decision.kind === "serve") {
    // La session de la personne est rafraîchie ici, avant la page (V02-01, lib/supabase/proxy.ts)
    response = await avecSession(request, decision.community);
  } else if (decision.kind === "unknown") {
    response = neutre(request, "/adresse-inconnue", 404);
  } else {
    response = neutre(request, "/indisponible", 503, { "Retry-After": "30" });
  }

  // Cahier 6.6 et décision 19 : l'application n'est jamais indexée. On NE bloque PAS dans robots.txt : un robot
  // bloqué ne lit jamais cette consigne. (next.config.ts pose aussi cet en-tête, y compris sur les fichiers statiques.)
  response.headers.set("X-Robots-Tag", NOINDEX);
  return response;
}

export const config = {
  // Tout, sauf les fichiers qui n'ont pas besoin de savoir de quelle communauté il s'agit
  matcher: [
    // Sauf aussi le crochet d'envoi de Supabase Auth (V02-15) : appelé par le serveur de Supabase, à une adresse qui n'est
    // celle d'aucune communauté ; il vérifie lui-même la signature de l'appel. De même, le réveil de la file des
    // notifications poussées (V06-18), appelé par la base, qui vérifie son secret. Et la santé de l'application (lot P5),
    // appelée par un service de surveillance à n'importe quelle adresse ; elle ne rend aucune donnée
    "/((?!_next/static|_next/image|favicon\\.ico|api/auth/courriel$|api/push/file$|api/sante$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
