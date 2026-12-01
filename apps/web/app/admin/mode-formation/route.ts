import { originFromHost } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { verifierAccesAdmin } from "../../../lib/admin/acces";
import {
  EGLISE_ACTIVE_COOKIE,
  EGLISE_ACTIVE_COOKIE_PATH,
  EGLISE_ACTIVE_DUREE,
} from "../../../lib/admin/eglise-active";
import { getCurrentCommunity } from "../../../lib/community";
import { journaliser, journaliserErreur } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";

// V07-12 · « Ouvrir le mode formation » (Paramètres, super admin d'une église réelle). Comme le sélecteur
// (/admin/eglise-active), une route plutôt qu'une Server Action : une vraie redirection vers le tableau de bord, avec
// l'église de formation devenue l'église active.
// La base décide de tout (open_training_church : session active, aal2, super admin d'une église RÉELLE de la
// communauté ; une seule église de formation par communauté). Contrôle de l'origine (CSRF) comme le sélecteur.
export async function POST(request: NextRequest) {
  const attendue = originFromHost(request.headers.get("host"));
  if (attendue === null || request.headers.get("origin") !== attendue) {
    return new NextResponse(null, { status: 403 });
  }
  const acces = await verifierAccesAdmin();
  if (!acces.ok) return redirection("/admin/connexion");

  const [communaute, supabase] = await Promise.all([getCurrentCommunity(), getServerSupabase()]);
  if (communaute === null || supabase === null)
    return redirection("/admin/parametres?formation=refus");
  const { data: eglise, error } = await supabase.rpc("open_training_church", {
    p_community: communaute.id,
  });
  if (error !== null || typeof eglise !== "string") {
    journaliserErreur(
      "admin.formation_refusee",
      error ?? { code: "forme" },
      "open_training_church",
    );
    return redirection("/admin/parametres?formation=refus");
  }
  journaliser("admin.changement_espace", "formation");
  const reponse = redirection("/admin?espace=formation");
  reponse.cookies.set(EGLISE_ACTIVE_COOKIE, eglise, {
    path: EGLISE_ACTIVE_COOKIE_PATH,
    httpOnly: true,
    sameSite: "lax",
    secure: attendue.startsWith("https://"),
    maxAge: EGLISE_ACTIVE_DUREE,
  });
  return reponse;
}

// Redirection RELATIVE, 303 : suivie par un GET
function redirection(destination: string) {
  return new NextResponse(null, { status: 303, headers: { Location: destination } });
}
