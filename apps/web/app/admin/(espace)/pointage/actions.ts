"use server";

import { cardCheckinSchema, familyCheckinSchema } from "@kairo/core";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { journaliserErreur, journaliserException } from "../../../../lib/journal";

export type CheckinState = { state: "ready" | "recorded" | "error" };

// L'église active et l'auteur viennent de la session. Les fonctions SQL refont les contrôles
// de rôle, de module, de culte et de foyer ; aucun formulaire ne donne une autorisation.
export async function recordCard(_: CheckinState, form: FormData): Promise<CheckinState> {
  const parsed = cardCheckinSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { state: "error" };
  try {
    const [authority, db] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
    if (!authority || !db) return { state: "error" };
    const { error } = await db.rpc("record_member_card_attendance", {
      p_church: authority.eglise.id,
      p_service: parsed.data.serviceId,
      p_token: parsed.data.token,
    });
    if (error) {
      journaliserErreur(
        "pointage.carte_refusee",
        { code: error.code },
        "record_member_card_attendance",
      );
      return { state: "error" };
    }
    return { state: "recorded" };
  } catch (error) {
    journaliserException("pointage.carte", error, "record_member_card_attendance");
    return { state: "error" };
  }
}

export async function recordFamily(_: CheckinState, form: FormData): Promise<CheckinState> {
  const parsed = familyCheckinSchema.safeParse({
    ...Object.fromEntries(form),
    people: form.getAll("people"),
  });
  if (!parsed.success) return { state: "error" };
  try {
    const [authority, db] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
    if (!authority || !db) return { state: "error" };
    const { error } = await db.rpc("record_checkin_family", {
      p_church: authority.eglise.id,
      p_service: parsed.data.serviceId,
      p_membership: parsed.data.membershipId,
      p_people: parsed.data.people,
    });
    if (error) {
      journaliserErreur("pointage.foyer_refuse", { code: error.code }, "record_checkin_family");
      return { state: "error" };
    }
    return { state: "recorded" };
  } catch (error) {
    journaliserException("pointage.foyer", error, "record_checkin_family");
    return { state: "error" };
  }
}
