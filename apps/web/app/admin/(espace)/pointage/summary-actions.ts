"use server";
import { attendanceSummarySchema, serviceIdSchema, type AttendanceSummary } from "@kairo/core";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";

export async function loadAttendanceSummary(serviceId: string): Promise<AttendanceSummary | null> {
  if (!serviceIdSchema.safeParse(serviceId).success) return null;
  try {
    const [authority, db] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
    if (!authority || !db) return null;
    const { data, error } = await db.rpc("attendance_summary", {
      p_church: authority.eglise.id,
      p_service: serviceId,
    });
    const parsed = attendanceSummarySchema.safeParse(data);
    return !error && parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
