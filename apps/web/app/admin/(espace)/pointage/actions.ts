"use server";

import { activeChurchChoiceSchema, cardCheckinSchema, familyCheckinSchema } from "@kairo/core";
import { cookies } from "next/headers";
import { EGLISE_ACTIVE_COOKIE } from "../../../../lib/admin/eglise-active";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { journaliserErreur, journaliserException } from "../../../../lib/journal";

export type CheckinState = { state: "ready" | "recorded" | "error" };

// L'église active et l'auteur viennent de la session. Les fonctions SQL refont les contrôles
// de rôle, de module, de culte et de foyer ; aucun formulaire ne donne une autorisation.
// Lot P6 · P6-03 · Un appel par scan (< 300 ms à chaud). L'église vient du cookie du sélecteur, qui ne donne AUCUN
// droit : record_member_card_attendance revérifie tout (session active, rôle accueil, pasteur ou super admin en aal2,
// module Présences, culte de CETTE église en cours, carte de la communauté). Seulement si la base refuse le droit
// (42501 : cookie périmé, église plus administrée) ou sans cookie, l'action retombe sur l'église active calculée.
export async function recordCard(_: CheckinState, form: FormData): Promise<CheckinState> {
  const parsed = cardCheckinSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { state: "error" };
  try {
    const [jar, db] = await Promise.all([cookies(), getServerSupabase()]);
    if (!db) return { state: "error" };
    const pointer = (church: string) =>
      db.rpc("record_member_card_attendance", {
        p_church: church,
        p_service: parsed.data.serviceId,
        p_token: parsed.data.token,
      });
    const choix = activeChurchChoiceSchema.safeParse(jar.get(EGLISE_ACTIVE_COOKIE)?.value);
    let { error } = choix.success ? await pointer(choix.data) : { error: null };
    if (!choix.success || error?.code === "42501") {
      const authority = await getActiveChurchAuthority();
      if (!authority) return { state: "error" };
      // Même église que le cookie : la base a déjà répondu, on ne redemande pas
      if (!choix.success || authority.eglise.id !== choix.data)
        ({ error } = await pointer(authority.eglise.id));
    }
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
