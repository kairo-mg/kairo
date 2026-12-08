import { ENTRY_COOKIE_SECONDS, originFromHost, signEntryCookie } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentCommunity } from "../../lib/community";
import { readMemberInvitation, MEMBER_INVITATION_COOKIE } from "../../lib/member-invitations";
import { COOKIE_ENTREE, getQrSecret } from "../../lib/qr";

// V03-06 · Le lien ouvre le parcours existant, sans consommer l'invitation avant le consentement.
// La consommation unique aura lieu dans submit_member_invitation, lors de l'envoi du formulaire.
export async function GET(request: NextRequest) {
  const community = await getCurrentCommunity();
  const token = request.nextUrl.searchParams.get("jeton") ?? "";
  const secret = getQrSecret();
  // Un lien faux, expiré ou déjà utilisé reçoit la même réponse, sans révéler le destinataire.
  const invalid = () =>
    new NextResponse(null, {
      status: 303,
      headers: {
        Location: "/entree?raison=scan",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  if (!community || !secret) return invalid();
  const invitation = await readMemberInvitation(community.cell, community.id, token);
  if (!invitation) return invalid();
  // Retirer le jeton de l'adresse et interdire cache/référent limite sa propagation après l'ouverture.
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: "/inscription",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
  const options = {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: originFromHost(request.headers.get("host"))?.startsWith("https://") ?? true,
    maxAge: ENTRY_COOKIE_SECONDS,
  };
  // Le cookie signé ouvre les étapes ; le second garde la preuve d'invitation pour la vérification en base.
  // HttpOnly empêche le JavaScript de la page de lire ces deux cookies.
  response.cookies.set(
    COOKIE_ENTREE,
    await signEntryCookie(secret, { community: community.id, slug: invitation.slug }, Date.now()),
    options,
  );
  response.cookies.set(MEMBER_INVITATION_COOKIE, token, options);
  return response;
}
