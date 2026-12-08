"use server";
import {
  offlineEntrySchema,
  offlinePersonSchema,
  serviceIdSchema,
  offlineScopeKey,
  type OfflineEntry,
  type OfflineSnapshot,
  type OfflineSyncResult,
} from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";

export async function loadOfflineDirectory(serviceId: string): Promise<OfflineSnapshot | null> {
  if (!serviceIdSchema.safeParse(serviceId).success) return null;
  try {
    const [access, community, db] = await Promise.all([
      verifierAccesAdmin(),
      getCurrentCommunity(),
      getServerSupabase(),
    ]);
    if (!access.ok || !community || !db) return null;
    const [{ data, error }, { data: claims, error: claimsError }] = await Promise.all([
      db.rpc("offline_attendance_directory", { p_church: access.eglise.id, p_service: serviceId }),
      db.auth.getClaims(),
    ]);
    const people = offlinePersonSchema.array().safeParse(data);
    const exp = claims?.claims.exp;
    if (
      error ||
      claimsError ||
      !people.success ||
      typeof exp !== "number" ||
      !Number.isFinite(exp) ||
      exp * 1000 <= Date.now()
    )
      return null;
    return {
      scope: {
        communityId: community.id,
        userId: access.utilisateur.userId,
        churchId: access.eglise.id,
      },
      sessionId: access.utilisateur.sessionId,
      serviceId,
      expiresAt: exp * 1000,
      people: people.data,
    };
  } catch {
    return null;
  }
}

export async function syncOfflineEntry(input: OfflineEntry): Promise<OfflineSyncResult> {
  const entry = offlineEntrySchema.safeParse(input);
  if (!entry.success) return "refused";
  try {
    const [access, community, db] = await Promise.all([
      verifierAccesAdmin(),
      getCurrentCommunity(),
      getServerSupabase(),
    ]);
    if (!access.ok || !community || !db) return "refused";
    const scope = {
      communityId: community.id,
      userId: access.utilisateur.userId,
      churchId: access.eglise.id,
    };
    if (offlineScopeKey(entry.data.scope) !== offlineScopeKey(scope)) return "refused";
    const { data, error } = await db.rpc("sync_offline_attendance", {
      p_church: scope.churchId,
      p_service: entry.data.serviceId,
      p_person: entry.data.personId,
      p_client: entry.data.clientId,
      ...(entry.data.reason ? { p_reason: entry.data.reason } : {}),
    });
    if (error) {
      if (error.code === "23514" && error.message === "Motif de correction requis")
        return "needsReason";
      return error.code === "42501" || error.code === "23514" ? "refused" : "unavailable";
    }
    return typeof data === "string" ? "recorded" : "unavailable";
  } catch {
    return "unavailable";
  }
}
