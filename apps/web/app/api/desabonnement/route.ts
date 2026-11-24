import { unsubscribeTokenSchema } from "@kairo/core";
import { journaliser } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";

// V06-07 · Le désabonnement « en un clic » depuis la messagerie (en-têtes List-Unsubscribe et List-Unsubscribe-Post,
// RFC 8058, exigés par Gmail et Yahoo pour les envois groupés). La messagerie envoie un POST : un robot qui ne fait
// qu'OUVRIR les liens (GET) ne désabonne personne. Le lien visible du courriel, lui, mène à /desabonnement, qui demande
// une confirmation. Même règle que la page : la base vérifie la signature et ne fait que retirer ce consentement.
export async function POST(requete: Request): Promise<Response> {
  const jeton = unsubscribeTokenSchema.safeParse(new URL(requete.url).searchParams.get("t"));
  if (!jeton.success) return new Response(null, { status: 400 });
  const supabase = await getServerSupabase();
  if (supabase === null) return new Response(null, { status: 503 });
  const { data, error } = await supabase.rpc("unsubscribe_email_announcements", {
    p_token: jeton.data,
  });
  if (error !== null) journaliser("desabonnement.refuse", error);
  return new Response(null, { status: typeof data === "string" && data !== "" ? 200 : 400 });
}
