"use server";

import {
  avertissementDirectSchema,
  notificationPreferencesSchema,
  pushEndpointSchema,
  pushSubscriptionSchema,
} from "@kairo/core";
import { cookies } from "next/headers";
import { erreurDeLaBase, type EtatAction } from "../../../../lib/admin/etat-action";
import { getCurrentPerson } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { egliseDuFidele } from "../../../../lib/fidele";
import { journaliserErreur } from "../../../../lib/journal";
import { COOKIE_APPAREIL } from "../../../../lib/push/appareil";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V06-18 · Les notifications sur CET appareil et les préférences de la personne. La base décide (la personne elle-même,
// membre de l'église ; un appareil déjà enregistré passe à la personne connectée) et journalise.
// L'identifiant de l'appareil est gardé dans un cookie : à la déconnexion, l'appareil est retiré (un téléphone partagé
// ne reçoit plus les notifications de la personne qui s'est déconnectée).
export type EtatAppareil = { ok: true } | { ok: false };

export async function enregistrerAppareil(entree: unknown): Promise<EtatAppareil> {
  const saisie = pushSubscriptionSchema.safeParse(entree);
  if (!saisie.success) return { ok: false };
  const [personne, supabase, communaute] = await Promise.all([
    getCurrentPerson(),
    getServerSupabase(),
    getCurrentCommunity(),
  ]);
  if (personne === null || supabase === null || communaute === null) return { ok: false };
  const eglise = await egliseDuFidele(supabase, communaute.id);
  if (eglise === null) return { ok: false };
  const { data: id, error } = await supabase.rpc("save_push_subscription", {
    p_church: eglise,
    p_endpoint: saisie.data.endpoint,
    p_p256dh: saisie.data.keys.p256dh,
    p_auth: saisie.data.keys.auth,
  });
  if (error !== null || !id) {
    journaliserErreur("push.appareil_refuse", error ?? { code: "vide" }, "save_push_subscription");
    return { ok: false };
  }
  (await cookies()).set(COOKIE_APPAREIL, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return { ok: true };
}

export async function retirerAppareil(entree: unknown): Promise<EtatAppareil> {
  const saisie = pushEndpointSchema.safeParse(entree);
  if (!saisie.success) return { ok: false };
  const supabase = await getServerSupabase();
  if (supabase === null) return { ok: false };
  const { error } = await supabase.rpc("remove_push_subscription", {
    p_endpoint: saisie.data.endpoint,
  });
  if (error !== null) {
    journaliserErreur("push.retrait_refuse", error, "remove_push_subscription");
    return { ok: false };
  }
  (await cookies()).delete(COOKIE_APPAREIL);
  return { ok: true };
}

export async function enregistrerPreferences(
  _precedent: EtatAction,
  formulaire: FormData,
): Promise<EtatAction> {
  const champ = (nom: string) => formulaire.get(nom);
  const saisie = notificationPreferencesSchema.safeParse({
    churchId: champ("churchId"),
    announcements: champ("announcements"),
    groups: champ("groups"),
    live: champ("live"),
    alerts: champ("alerts"),
    quietHours: champ("quietHours"),
    quietStart: champ("quietStart"),
    quietEnd: champ("quietEnd"),
    liveDuringQuiet: champ("liveDuringQuiet"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  const p = saisie.data;
  const { error } = await supabase.rpc("set_my_notification_preferences", {
    p_church: p.churchId,
    p_announcements: p.announcements,
    p_groups: p.groups,
    p_live: p.live,
    p_alerts: p.alerts,
    p_quiet_hours: p.quietHours,
    p_quiet_start: p.quietStart,
    p_quiet_end: p.quietEnd,
    p_live_during_quiet: p.liveDuringQuiet,
  });
  if (error !== null) {
    journaliserErreur("push.preferences_refusees", error, "set_my_notification_preferences");
    return erreurDeLaBase(error.code);
  }
  return { etat: "fait" };
}

// Lot D2 · L'interrupteur « M'avertir au début du culte » de la page Direct (planche « direct ») : la même préférence
// que dans les réglages (live). Les autres préférences sont relues puis renvoyées telles quelles : la base n'a qu'une
// fonction d'écriture, qui décide et journalise.
export async function changerAvertissementDirect(entree: unknown): Promise<EtatAppareil> {
  const saisie = avertissementDirectSchema.safeParse(entree);
  if (!saisie.success) return { ok: false };
  const supabase = await getServerSupabase();
  if (supabase === null) return { ok: false };
  const { churchId, live } = saisie.data;
  const { data, error: lecture } = await supabase.rpc("my_notification_preferences", {
    p_church: churchId,
  });
  const p = data?.[0];
  if (lecture !== null || p === undefined) {
    journaliserErreur(
      "push.preferences_illisibles",
      lecture ?? { code: "vide" },
      "my_notification_preferences",
    );
    return { ok: false };
  }
  const { error } = await supabase.rpc("set_my_notification_preferences", {
    p_church: churchId,
    p_announcements: p.announcements,
    p_groups: p.groups,
    p_live: live,
    p_alerts: p.alerts,
    p_quiet_hours: p.quiet_hours,
    p_quiet_start: p.quiet_start,
    p_quiet_end: p.quiet_end,
    p_live_during_quiet: p.live_during_quiet,
  });
  if (error !== null) {
    journaliserErreur("push.preferences_refusees", error, "set_my_notification_preferences");
    return { ok: false };
  }
  return { ok: true };
}
