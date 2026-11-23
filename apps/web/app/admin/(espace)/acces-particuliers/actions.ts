"use server";
import { sensitiveGrantSchema, sensitiveGrantIdSchema } from "@kairo/core";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { sendSensitiveAccessNotice } from "../../../../lib/sensitive-access/notice";
export type SensitiveChangeResult =
  | { ok: true; noticeSent: boolean; unchanged?: boolean }
  | { ok: false; error: "invalid" | "refused" | "duplicate" | "technical" };
export async function grantSensitiveAccess(input: unknown): Promise<SensitiveChangeResult> {
  const parsed = sensitiveGrantSchema.safeParse(input);
  if (!parsed.success || (parsed.data.expiresAt && Date.parse(parsed.data.expiresAt) <= Date.now()))
    return { ok: false, error: "invalid" };
  try {
    const access = await verifierAccesAdmin(),
      authority = await getActiveChurchAuthority(),
      db = await getServerSupabase();
    if (!access.ok || !authority?.isPrincipalPastor || !db) return { ok: false, error: "refused" };
    const { data, error } = await db.rpc("grant_sensitive_access", {
      p_church: access.eglise.id,
      p_membership: parsed.data.membershipId,
      p_scope: parsed.data.scope,
      p_reason: parsed.data.reason,
      ...(parsed.data.expiresAt ? { p_expires_at: parsed.data.expiresAt } : {}),
    });
    if (error || typeof data !== "string")
      return {
        ok: false,
        error:
          error?.code === "23505"
            ? "duplicate"
            : error?.code === "23514"
              ? "invalid"
              : error?.code === "42501"
                ? "refused"
                : "technical",
      };
    // La décision est déjà enregistrée : un échec de courriel ne rétablit pas un droit retiré.
    return {
      ok: true,
      noticeSent: await sendSensitiveAccessNotice(
        db,
        data,
        access.eglise.name,
        access.eglise.timezone,
      ),
    };
  } catch {
    return { ok: false, error: "technical" };
  }
}
export async function revokeSensitiveAccess(grantId: string): Promise<SensitiveChangeResult> {
  if (!sensitiveGrantIdSchema.safeParse(grantId).success) return { ok: false, error: "invalid" };
  try {
    const access = await verifierAccesAdmin(),
      authority = await getActiveChurchAuthority(),
      db = await getServerSupabase();
    if (!access.ok || !authority?.isPrincipalPastor || !db) return { ok: false, error: "refused" };
    const { data, error } = await db.rpc("revoke_sensitive_access", { p_grant: grantId });
    if (error) return { ok: false, error: error.code === "42501" ? "refused" : "technical" };
    if (data === false) return { ok: true, noticeSent: false, unchanged: true };
    // La décision est déjà enregistrée : un échec de courriel ne rétablit pas un droit retiré.
    return {
      ok: true,
      noticeSent: await sendSensitiveAccessNotice(
        db,
        grantId,
        access.eglise.name,
        access.eglise.timezone,
      ),
    };
  } catch {
    return { ok: false, error: "technical" };
  }
}
export async function resendSensitiveAccessNotice(grantId: string): Promise<boolean> {
  if (!sensitiveGrantIdSchema.safeParse(grantId).success) return false;
  try {
    const access = await verifierAccesAdmin(),
      authority = await getActiveChurchAuthority(),
      db = await getServerSupabase();
    return access.ok && authority?.isPrincipalPastor === true && db !== null
      ? await sendSensitiveAccessNotice(db, grantId, access.eglise.name, access.eglise.timezone)
      : false;
  } catch {
    return false;
  }
}
