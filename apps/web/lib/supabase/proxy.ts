import { getCellConfig, isLocalHost, type Community } from "@kairo/core";
import { createSessionClient } from "@kairo/db";
import { NextResponse, type NextRequest } from "next/server";

// Le rafraîchissement de la session, dans le proxy, AVANT la page (V02-01).
//
// Pourquoi ici : un jeton d'accès vit une heure. Quand il expire, il faut en obtenir un nouveau et RÉÉCRIRE les
// cookies. Un composant serveur n'a pas le droit d'écrire un cookie ; le proxy, si. Il le fait donc avant la page,
// et passe les nouveaux cookies à la page (dans la requête) et au navigateur (dans la réponse).
//
// Règles :
//   - seulement pour une communauté servie (jamais sur une page neutre) ;
//   - seulement si la requête porte un cookie de session (« sb-… ») : un visiteur sans compte ne coûte aucun appel ;
//   - une réponse qui écrit des cookies de session n'est JAMAIS gardée en cache (en-têtes fournis par @supabase/ssr) :
//     sinon la session d'une personne pourrait être servie à une autre ;
//   - si le rafraîchissement échoue (base lente, jeton invalide), la page s'affiche quand même : getSessionUser()
//     dira « non connecté ». Une panne d'Auth ne doit pas rendre toute l'église inaccessible.
export async function avecSession(
  request: NextRequest,
  community: Community,
): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  if (!request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"))) return response;

  try {
    const { url, publishableKey } = getCellConfig(community.cell);
    const supabase = createSessionClient(
      url,
      publishableKey,
      {
        getAll: () => request.cookies.getAll(),
        setAll: (liste, entetes) => {
          // 1. la page de cette requête voit les nouveaux cookies...
          for (const { name, value } of liste) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          // 2. ... et le navigateur les reçoit, sans que la réponse soit mise en cache
          for (const { name, value, options } of liste) response.cookies.set(name, value, options);
          for (const [nom, valeur] of Object.entries(entetes)) response.headers.set(nom, valeur);
        },
      },
      { secure: !isLocalHost(request.headers.get("host")) },
    );
    // RIEN entre la création du client et getClaims : c'est cet appel qui vérifie et, au besoin, renouvelle le jeton
    await supabase.auth.getClaims();
  } catch {
    // Session non rafraîchie : la page s'affiche, la personne sera vue comme non connectée
  }
  return response;
}
