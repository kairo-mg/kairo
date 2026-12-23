import { getSessionUser } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliser } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// Informations à jour pour tous les fidèles · L'empreinte de ce que l'espace fidèle affiche (fidele_version), que
// l'application ouverte demande toutes les 20 secondes (app/(fidele)/actualiser.tsx). Quand elle change, l'écran se
// met à jour sans rechargement.
//  - Lue avec la session de la personne : la fonction ne rend rien sans fiche ni session active.
//  - Aucune entrée : la communauté vient du domaine (proxy), la personne de sa session.
//  - Rien d'autre qu'un md5 : jamais le contenu d'une annonce ou d'un programme. Jamais en cache, jamais indexée.
export const dynamic = "force-dynamic";

// PostgREST : « Could not find the function » (la migration fidele_version n'est pas encore passée)
const FONCTION_ABSENTE = "PGRST202";
const ENTETES = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };

export async function GET() {
  const community = await getCurrentCommunity();
  if (community === null) return new Response(null, { status: 404, headers: ENTETES });
  const supabase = await getServerSupabase();
  if (supabase === null) return new Response(null, { status: 503, headers: ENTETES });
  // Pas connecté (session vérifiée sur place, sans appel à la base) : 401, sans appeler la fonction
  if ((await getSessionUser()) === null)
    return new Response(null, { status: 401, headers: ENTETES });
  const { data, error } = await supabase.rpc("fidele_version", { p_community: community.id });
  // La fonction n'existe pas encore dans cette base : le code est déployé par Vercel dès la fusion, la migration
  // part ensuite depuis main. 404 sans journal : l'application cesse de demander et reste comme avant.
  if (error?.code === FONCTION_ABSENTE)
    return new Response(null, { status: 404, headers: ENTETES });
  if (error !== null) {
    journaliser("fidele_version.erreur", error);
    return new Response(null, { status: 503, headers: ENTETES });
  }
  // null : pas de fiche, ou session révoquée ou expirée. L'application ne relance rien ; la prochaine page renverra
  // la personne à la connexion.
  if (data === null) return new Response(null, { status: 401, headers: ENTETES });
  return Response.json({ version: data }, { headers: ENTETES });
}
