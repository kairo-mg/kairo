import { emailLinkParamsSchema } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { findPersonInCommunity } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-07 · Le lien du courriel de connexion : /auth/confirmer?token_hash=…&type=email
// Mêmes règles que le code (app/(auth)/connexion/actions.ts) : le jeton est vérifié par Supabase Auth, puis la personne
// doit avoir une fiche dans la communauté de cette adresse. Toute erreur renvoie à la connexion, avec un message clair.
// On ne redirige JAMAIS vers une adresse venue de la requête (pas de paramètre « next ») : seulement « / » ou /connexion.

function vers(request: NextRequest, chemin: string) {
  const url = request.nextUrl.clone();
  url.pathname = chemin;
  url.search = "";
  return url;
}

export async function GET(request: NextRequest) {
  const parametres = emailLinkParamsSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  const erreur = (code: "lien" | "fiche") => {
    const url = vers(request, "/connexion");
    url.searchParams.set("erreur", code);
    return NextResponse.redirect(url);
  };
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
  return NextResponse.redirect(vers(request, "/"));
}
