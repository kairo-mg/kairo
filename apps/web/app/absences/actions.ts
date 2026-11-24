"use server";
import { absenceNoticeSchema, absenceIdSchema } from "@kairo/core";
import { getCurrentPerson } from "../../lib/auth";
import { getServerSupabase } from "../../lib/supabase/server";
export type AbsenceResult =
  { ok: true } | { ok: false; error: "invalid" | "refused" | "technical" };
export async function createAbsenceNotice(input: unknown): Promise<AbsenceResult> {
  const parsed = absenceNoticeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const person = await getCurrentPerson(),
      db = await getServerSupabase();
    if (!person || !db) return { ok: false, error: "refused" };
    // La base dérive le titulaire depuis la session ; le client ne choisit jamais person_id.
    const { error } = await db.rpc("create_absence_notice", {
      p_membership: parsed.data.membershipId,
      p_starts_on: parsed.data.startsOn,
      p_ends_on: parsed.data.endsOn,
      p_kind: parsed.data.kind,
    });
    return error
      ? {
          ok: false,
          error:
            error.code === "42501" ? "refused" : error.code === "23514" ? "invalid" : "technical",
        }
      : { ok: true };
  } catch {
    return { ok: false, error: "technical" };
  }
}
export async function cancelAbsenceNotice(input: unknown): Promise<AbsenceResult> {
  const parsed = absenceIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  try {
    const person = await getCurrentPerson(),
      db = await getServerSupabase();
    if (!person || !db) return { ok: false, error: "refused" };
    const { error } = await db.rpc("cancel_absence_notice", { p_notice: parsed.data });
    return error
      ? { ok: false, error: error.code === "42501" ? "refused" : "technical" }
      : { ok: true };
  } catch {
    return { ok: false, error: "technical" };
  }
}
