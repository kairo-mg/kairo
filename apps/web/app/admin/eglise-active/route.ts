import { activeChurchChoiceSchema, originFromHost } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { verifierAccesAdmin } from "../../../lib/admin/acces";
import {
  EGLISE_ACTIVE_COOKIE,
  EGLISE_ACTIVE_COOKIE_PATH,
  EGLISE_ACTIVE_DUREE,
} from "../../../lib/admin/eglise-active";
import { getAdminChurches } from "../../../lib/auth";
import { journaliser } from "../../../lib/journal";

// V02-13 · Changer d'église active : le formulaire du sélecteur (barre du haut) envoie l'identifiant de l'église.
// Une route plutôt qu'une Server Action, comme la déconnexion : une vraie redirection HTTP, relative, vers le tableau
// de bord (l'écran ouvert ne vaut peut-être rien pour l'autre église).
//
// Garde-fous :
//   - CSRF : seule une requête venue de CETTE adresse (en-tête Origin) est acceptée ;
//   - accès complet à l'administration exigé (session, rôle, aal2 : la même vérification que le gabarit) ;
//   - l'église doit être l'une de celles que la personne administre (admin_churches) : sinon, rien ne change.
// Le cookie ne donne aucun droit : la base vérifie chaque ligne par église (RLS).
export async function POST(request: NextRequest) {
  const attendue = originFromHost(request.headers.get("host"));
  if (attendue === null || request.headers.get("origin") !== attendue) {
    return new NextResponse(null, { status: 403 });
  }

  const acces = await verifierAccesAdmin();
  if (!acces.ok) return redirection("/admin/connexion");

  const choix = activeChurchChoiceSchema.safeParse(
    (await request.formData().catch(() => null))?.get("eglise"),
  );
  const eglises = await getAdminChurches();
  const eglise = choix.success ? eglises.find((e) => e.id === choix.data) : undefined;
  if (eglise === undefined) {
    journaliser("admin.eglise_active_refusee", {
      code: choix.success ? "non_administree" : "invalide",
    });
    return redirection("/admin");
  }

  // V07-12 · Le tableau de bord annonce le changement d'espace (planche : « Mode formation : données fictives. »,
  // « Retour à l'église réelle »), seulement pour qui a une église de formation
  const espace = eglise.isTraining
    ? "?espace=formation"
    : eglises.some((e) => e.isTraining)
      ? "?espace=reelle"
      : "";
  if (espace !== "")
    journaliser("admin.changement_espace", eglise.isTraining ? "formation" : "reelle");
  const reponse = redirection(`/admin${espace}`);
  reponse.cookies.set(EGLISE_ACTIVE_COOKIE, eglise.id, {
    path: EGLISE_ACTIVE_COOKIE_PATH,
    httpOnly: true,
    sameSite: "lax",
    secure: attendue.startsWith("https://"),
    maxAge: EGLISE_ACTIVE_DUREE,
  });
  return reponse;
}

// Redirection RELATIVE (le navigateur la complète avec l'adresse de la communauté), 303 : suivie par un GET
function redirection(destination: string) {
  return new NextResponse(null, { status: 303, headers: { Location: destination } });
}
