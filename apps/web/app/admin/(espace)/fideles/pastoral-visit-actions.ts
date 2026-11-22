"use server";
import {
  pastoralMembershipSchema,
  pastoralVisitSchema,
  pastoralVisitRowSchema,
  type PastoralVisit,
} from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getServerSupabase } from "../../../../lib/supabase/server";
export async function readPastoralVisits(
  membershipId: string,
): Promise<{ ok: true; visits: PastoralVisit[] } | { ok: false }> {
  if (!pastoralMembershipSchema.safeParse(membershipId).success) return { ok: false };
  try {
    const access = await verifierAccesAdmin(),
      db = await getServerSupabase();
    if (!access.ok || !db) return { ok: false };
    const { data, error } = await db.rpc("read_pastoral_visits", { p_membership: membershipId });
    const visits = pastoralVisitRowSchema.array().safeParse(data);
    return !error && visits.success ? { ok: true, visits: visits.data } : { ok: false };
  } catch {
    // Un compte rendu ne doit jamais accompagner une erreur technique.
    return { ok: false };
  }
}
export async function createPastoralVisit(input: unknown): Promise<boolean> {
  const parsed = pastoralVisitSchema.safeParse(input);
  if (!parsed.success) return false;
  try {
    const access = await verifierAccesAdmin(),
      db = await getServerSupabase();
    if (!access.ok || !db) return false;
    const { data, error } = await db.rpc("create_pastoral_visit", {
      p_membership: parsed.data.membershipId,
      p_kind: parsed.data.kind,
      p_happened_on: parsed.data.happenedOn,
      p_summary: parsed.data.summary,
      p_follow_up: parsed.data.followUp,
    });
    return !error && typeof data === "string";
  } catch {
    return false;
  }
}
