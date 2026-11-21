import { ENTRY_COOKIE_SECONDS, originFromHost, signEntryCookie } from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentCommunity } from "../../lib/community";
import { readMemberInvitation, MEMBER_INVITATION_COOKIE } from "../../lib/member-invitations";
import { COOKIE_ENTREE, getQrSecret } from "../../lib/qr";

export async function GET(request: NextRequest) {
  const community = await getCurrentCommunity();
  const token = request.nextUrl.searchParams.get("jeton") ?? "";
  const secret = getQrSecret();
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
  response.cookies.set(
    COOKIE_ENTREE,
    await signEntryCookie(secret, { community: community.id, slug: invitation.slug }, Date.now()),
    options,
  );
  response.cookies.set(MEMBER_INVITATION_COOKIE, token, options);
  return response;
}
