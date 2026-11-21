import { isAttendanceProofFresh, serviceIdSchema } from "@kairo/core";
import { cookies } from "next/headers";
import { getSessionUser } from "./auth";
import { getCurrentCommunity } from "./community";
import { COOKIE_ENTREE, lireEntree } from "./qr";
import { createAdminClient } from "./supabase/admin";

// La clé privilégiée ne sert qu'aux deux RPC dédiées au scan. Le cookie signé
// désigne le culte ; la session vérifiée désigne la personne. Aucun de ces choix ne vient du formulaire.
export async function getAttendanceScan() {
  const [community, user, jar] = await Promise.all([
    getCurrentCommunity(),
    getSessionUser(),
    cookies(),
  ]);
  if (!community || !user) return null;
  const entry = await lireEntree(jar.get(COOKIE_ENTREE)?.value, community.id);
  if (
    !entry?.service ||
    !serviceIdSchema.safeParse(entry.service).success ||
    entry.scannedAt === undefined ||
    !isAttendanceProofFresh(entry.scannedAt, Date.now())
  )
    return null;
  const admin = createAdminClient(community.cell);
  const params = {
    p_community: community.id,
    p_slug: entry.slug,
    p_service: entry.service,
    p_user: user.userId,
  };
  const { data, error } = await admin.rpc("scanned_service", params);
  if (error || !data?.[0]) return null;
  return { admin, params, scannedAt: entry.scannedAt, service: data[0] };
}
