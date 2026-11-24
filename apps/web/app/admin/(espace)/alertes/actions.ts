"use server";
import { absenceIdSchema } from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";
import type { AbsenceResult } from "../../../absences/actions";
export async function markAbsenceNotificationRead(input: unknown): Promise<AbsenceResult> {
  const parsed = absenceIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const access = await verifierAccesAdmin(),
      authority = await getActiveChurchAuthority(),
      db = await getServerSupabase();
    if (
      !access.ok ||
      !authority?.roles.some((role) => role === "pastor" || role === "tribe_leader") ||
      !db
    )
      return { ok: false, error: "refused" };
    const { error } = await db.rpc("mark_absence_notification_read", {
      p_notification: parsed.data,
    });
    return error
      ? { ok: false, error: error.code === "42501" ? "refused" : "technical" }
      : { ok: true };
  } catch {
    return { ok: false, error: "technical" };
  }
}
