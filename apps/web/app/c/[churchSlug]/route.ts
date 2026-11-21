import {
  ENTRY_COOKIE_SECONDS,
  serviceIdSchema,
  originFromHost,
  signEntryCookie,
  verifyQrToken,
} from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentCommunity } from "../../../lib/community";
import { journaliser } from "../../../lib/journal";
import { COOKIE_ENTREE, COOKIE_INSCRIPTION, getQrSecret } from "../../../lib/qr";

// V03-01 · L'entrée par le QR de l'église : /c/<slug>?t=<jeton>. Le jeton est vérifié AVANT toute lecture de la base,
// avec l'église désignée par l'adresse : un lien faux ou trop vieux (plus d'une minute) reçoit la même réponse, que
// l'église existe ou non (décision 19 : rien n'est révélé). Un scan valide pose le cookie d'entrée signé (20 minutes),
// qui ouvrira l'inscription (V03-02), puis mène à /entree. Fermé sans clé (QR_SIGNING_SECRET).
// Redirections RELATIVES (V02-07) ; 303 : suivies par un GET.
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function vers(chemin: string) {
  return new NextResponse(null, { status: 303, headers: { Location: chemin } });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ churchSlug: string }> },
) {
  const [{ churchSlug }, communaute] = await Promise.all([params, getCurrentCommunity()]);
  const secret = getQrSecret();
  if (secret === null) {
    journaliser("entree.cle_absente", "QR_SIGNING_SECRET");
    return vers("/entree?raison=indisponible");
  }
  const jeton = request.nextUrl.searchParams.get("t");
  const service = request.nextUrl.searchParams.get("service");
  if (service !== null && !serviceIdSchema.safeParse(service).success)
    return vers("/entree?raison=scan");
  const scope = {
    community: communaute?.id ?? "",
    slug: churchSlug,
    ...(service ? { service } : {}),
  };
  const valable =
    communaute !== null &&
    SLUG.test(churchSlug) &&
    churchSlug.length <= 80 &&
    (await verifyQrToken(secret, scope, jeton, Date.now()));
  if (!valable || communaute === null)
    return vers(service ? "/entree?raison=expire" : "/entree?raison=scan");

  const reponse = vers("/entree");
  reponse.cookies.delete("kairo-invitation-fidele");
  reponse.cookies.delete(COOKIE_INSCRIPTION);
  reponse.cookies.set(COOKIE_ENTREE, await signEntryCookie(secret, scope, Date.now()), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: originFromHost(request.headers.get("host"))?.startsWith("https://") ?? true,
    maxAge: ENTRY_COOKIE_SECONDS,
  });
  return reponse;
}
