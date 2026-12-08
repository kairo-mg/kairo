"use server";
import { attendanceCorrectionSchema } from "@kairo/core";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";
import type { CheckinState } from "./actions";

export async function correctAttendance(_: CheckinState, form: FormData): Promise<CheckinState> {
  const parsed = attendanceCorrectionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { state: "error" };
  try {
    const [authority, db] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
    if (!authority || !db) return { state: "error" };
    const { error } = await db.rpc("correct_attendance", {
      p_church: authority.eglise.id,
      p_service: parsed.data.serviceId,
      p_person: parsed.data.personId,
      p_present: parsed.data.present,
      p_reason: parsed.data.reason,
    });
    // Le motif libre ne doit jamais partir dans les journaux techniques.
    if (error) return { state: "error" };
    return { state: "recorded" };
  } catch {
    return { state: "error" };
  }
}
