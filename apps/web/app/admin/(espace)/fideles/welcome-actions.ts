"use server";

import { membershipIdSchema, welcomeMembershipSchema } from "@kairo/core";
import QRCode from "qrcode";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { journaliserErreur } from "../../../../lib/journal";

export type WelcomeState =
  { state: "ready" } | { state: "error" } | { state: "created"; membershipId: string };

export async function createWelcomeMembership(
  _: WelcomeState,
  form: FormData,
): Promise<WelcomeState> {
  const parsed = welcomeMembershipSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { state: "error" };
  const [authority, db] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (authority === null || db === null) return { state: "error" };
  const { data, error } = await db.rpc("create_welcome_membership", {
    p_church: authority.eglise.id,
    p_first_name: parsed.data.firstName,
    p_last_name: parsed.data.lastName,
    p_sex: parsed.data.sex,
    p_consent_version: parsed.data.consentVersion,
  });
  if (error !== null || typeof data !== "string") {
    if (error) journaliserErreur("welcome.creation_refusee", error, "create_welcome_membership");
    return { state: "error" };
  }
  return { state: "created", membershipId: data };
}

export type CardState = { state: "ready" | "error" } | { state: "issued"; image: string };
export async function issueMemberCard(_: CardState, form: FormData): Promise<CardState> {
  const parsed = membershipIdSchema.safeParse(form.get("membershipId"));
  if (!parsed.success) return { state: "error" };
  const [authority, db] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (!authority || !db) return { state: "error" };
  // L'église active est également vérifiée : aucun changement de contexte depuis un formulaire ancien.
  const { data: membership } = await db
    .from("memberships")
    .select("church_id")
    .eq("id", parsed.data)
    .maybeSingle();
  if (membership?.church_id !== authority.eglise.id) return { state: "error" };
  const { data: token, error } = await db.rpc("issue_member_card", { p_membership: parsed.data });
  if (error || typeof token !== "string") return { state: "error" };
  const svg = await QRCode.toString(token, { type: "svg", margin: 4, errorCorrectionLevel: "M" });
  return {
    state: "issued",
    image: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
  };
}
