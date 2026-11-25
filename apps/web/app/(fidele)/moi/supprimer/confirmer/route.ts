import { originFromHost, suppressionCompteSchema } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentCommunity } from "../../../../../lib/community";
import { courrielDeSuppression } from "../../../../../lib/courriels/suppression";
import { sendEmail } from "../../../../../lib/email";
import { journaliser, journaliserErreur } from "../../../../../lib/journal";
import { COOKIE_APPAREIL } from "../../../../../lib/push/appareil";
import { getServerSupabase } from "../../../../../lib/supabase/server";

// V06-26 · Supprimer mon compte : une route (comme la déconnexion, V02-07), pas une Server Action, car la session
// disparaît avec le compte et la réponse doit rediriger vers la connexion.
//  - CSRF : seule une requête venue de CETTE adresse (Origin) est acceptée ;
//  - Zod : la case « je comprends » et le nom complet (la base revérifie le nom, le rôle, les enfants à charge) ;
//  - delete_my_account : la procédure de V05-11 (anonymisation, compte supprimé, journal nettoyé) ;
//  - le courriel de confirmation part à l'adresse lue AVANT la suppression ; jamais un nom ni une adresse au journal ;
//  - l'appareil est nettoyé (session, cache, stockage, cookie de notifications).
function retour(erreur: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: `/moi/supprimer?erreur=${erreur}` },
  });
}

export async function POST(request: NextRequest) {
  const attendue = originFromHost(request.headers.get("host"));
  if (attendue === null || request.headers.get("origin") !== attendue) {
    return new NextResponse(null, { status: 403 });
  }
  const formulaire = await request.formData().catch(() => null);
  const saisie = suppressionCompteSchema.safeParse({
    comprends: formulaire?.get("comprends"),
    confirmation: formulaire?.get("confirmation"),
  });
  if (!saisie.success) return retour("nom");
  const [supabase, communaute] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || communaute === null) return retour("technique");

  const { data: utilisateur } = await supabase.auth.getUser();
  const { data: fiche } = utilisateur.user
    ? await supabase
        .from("persons")
        .select("email")
        .eq("user_id", utilisateur.user.id)
        .eq("community_id", communaute.id)
        .maybeSingle()
    : { data: null };

  const { error } = await supabase.rpc("delete_my_account", {
    p_community: communaute.id,
    p_confirmation: saisie.data.confirmation,
  });
  if (error !== null) {
    journaliserErreur("moi.suppression_refusee", error, "delete_my_account");
    if (error.code === "23514") return retour("nom");
    if (error.code === "23503") return retour(/enfant/i.test(error.message) ? "enfants" : "role");
    return retour("technique");
  }
  journaliser("moi.suppression_faite");

  if (fiche?.email) {
    try {
      const courriel = await courrielDeSuppression({ communaute, eglise: communaute.name });
      await sendEmail({ ...courriel, to: fiche.email });
    } catch {
      journaliser("moi.suppression_avis_non_envoye");
    }
  }
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  const reponse = new NextResponse(null, {
    status: 303,
    headers: { Location: "/connexion?compte=supprime", "Clear-Site-Data": '"cache", "storage"' },
  });
  reponse.cookies.delete(COOKIE_APPAREIL);
  return reponse;
}
