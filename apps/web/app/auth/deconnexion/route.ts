import { originFromHost, pushDeviceIdSchema } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_APPAREIL } from "../../../lib/push/appareil";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-07 · Déconnexion : un formulaire POST vers cette route, qui ferme la session de CET appareil (« local » ; les
// autres appareils : V02-16) puis renvoie une vraie redirection HTTP vers /connexion.
// Une route plutôt qu'une Server Action : après une Server Action, Next.js prépare la page suivante par une requête
// interne sans l'adresse de la communauté (le proxy y verrait « Adresse inconnue »).
//
// Contre la falsification de requête (CSRF) : seule une requête venue de CETTE adresse (en-tête Origin) déconnecte.
// Les cookies SameSite=Lax ne partent déjà pas avec un POST d'un autre site ; c'est une deuxième barrière.
export async function POST(request: NextRequest) {
  const attendue = originFromHost(request.headers.get("host"));
  const origine = request.headers.get("origin");
  if (attendue === null || origine !== attendue) {
    return new NextResponse(null, { status: 403 });
  }

  const supabase = await getServerSupabase();
  // V06-18 · Cet appareil ne reçoit plus les notifications de la personne (téléphone partagé) : il est retiré AVANT la
  // fin de la session (la base ne retire que les appareils de la personne connectée)
  const appareil = pushDeviceIdSchema.safeParse(request.cookies.get(COOKIE_APPAREIL)?.value);
  if (supabase !== null) {
    if (appareil.success) {
      await supabase.rpc("remove_push_subscription", { p_id: appareil.data }).then(
        () => undefined,
        () => undefined,
      );
    }
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
  // Redirection RELATIVE : le navigateur la complète avec l'adresse de la communauté. L'adresse que le serveur croit
  // avoir (request.nextUrl) peut être son adresse interne (localhost:3000), jamais celle de l'église.
  // 303 : le navigateur suit avec un GET (et non un nouveau POST).
  // La page de connexion de l'espace quitté (V02-08) : une liste fermée, jamais une adresse venue du formulaire
  const espace = (await request.formData().catch(() => null))?.get("espace");
  const destination = espace === "admin" ? "/admin/connexion" : "/connexion";
  const reponse = new NextResponse(null, {
    status: 303,
    headers: {
      Location: destination,
      // V06-17 · Les pages gardées pour la consultation hors ligne (accueil, messages) et le service worker sont effacés
      // de cet appareil : la personne suivante n'y lira rien. Les cookies ne sont pas touchés (la session est déjà close).
      "Clear-Site-Data": '"cache", "storage"',
    },
  });
  reponse.cookies.delete(COOKIE_APPAREIL);
  return reponse;
}
