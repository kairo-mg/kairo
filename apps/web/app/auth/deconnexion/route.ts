import { originFromHost } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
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
  if (supabase !== null) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
  // Redirection RELATIVE : le navigateur la complète avec l'adresse de la communauté. L'adresse que le serveur croit
  // avoir (request.nextUrl) peut être son adresse interne (localhost:3000), jamais celle de l'église.
  // 303 : le navigateur suit avec un GET (et non un nouveau POST).
  // La page de connexion de l'espace quitté (V02-08) : une liste fermée, jamais une adresse venue du formulaire
  const espace = (await request.formData().catch(() => null))?.get("espace");
  const destination = espace === "admin" ? "/admin/connexion" : "/connexion";
  return new NextResponse(null, { status: 303, headers: { Location: destination } });
}
