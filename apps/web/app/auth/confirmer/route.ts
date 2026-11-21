import { emailLinkParamsSchema } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { findPersonInCommunity } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { COOKIE_ENTREE, lireEntree } from "../../../lib/qr";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-07 · Le lien du courriel de connexion : /auth/confirmer?token_hash=…&type=email
// Mêmes règles que le code (app/(auth)/connexion/actions.ts) : le jeton est vérifié par Supabase Auth, puis la personne
// doit avoir une fiche dans la communauté de cette adresse. Toute erreur renvoie à la connexion, avec un message clair.
// On ne redirige JAMAIS vers une adresse venue de la requête (pas de paramètre « next ») : seulement « / » ou /connexion.

// Redirection RELATIVE (« / » ou « /connexion?erreur=… ») : le navigateur la complète avec l'adresse de la communauté.
// L'adresse que le serveur croit avoir (request.nextUrl) peut être son adresse interne (localhost:3000).
function vers(chemin: string) {
  return new NextResponse(null, { status: 303, headers: { Location: chemin } });
}

export async function GET(request: NextRequest) {
  const parametres = emailLinkParamsSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  const erreur = (code: "lien" | "fiche") => vers(`/connexion?erreur=${code}`);
  if (!parametres.success) return erreur("lien");

  const [supabase, community] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || community === null) return erreur("lien");

  try {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: parametres.data.token_hash,
      type: "email",
    });
    if (error !== null || !data.user) return erreur("lien");
    const fiche = await findPersonInCommunity(supabase, community.id, data.user.id);
    if (fiche === null) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      return erreur("fiche");
    }
  } catch {
    return erreur("lien");
  }
  // Seul le cookie signé choisit le retour ; aucune adresse fournie par le navigateur.
  const entry = await lireEntree(request.cookies.get(COOKIE_ENTREE)?.value, community.id);
  return vers(entry?.service ? "/presence" : "/");
}
