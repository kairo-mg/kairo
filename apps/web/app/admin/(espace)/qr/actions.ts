"use server";

import { QR_WINDOW_SECONDS, serviceIdSchema, originFromHost, qrToken, qrWindow } from "@kairo/core";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliserErreur } from "../../../../lib/journal";
import { getQrSecret } from "../../../../lib/qr";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-01 · Le QR de l'entrée de l'église ACTIVE, dessiné par le serveur : l'adresse /c/<slug>?t=<jeton de la fenêtre
// courante>, en image SVG. Le slug vient de la base (church_entry_slug : accueil, pasteur, super admin de CETTE église,
// aal2) : le navigateur ne choisit rien. La clé ne quitte jamais le serveur.
export type QrEntree =
  | { etat: "pret"; image: string; prochainDansMs: number }
  | { etat: "refuse" }
  | { etat: "indisponible" };

export async function qrDeLEntree(serviceId?: string): Promise<QrEntree> {
  if (serviceId !== undefined && !serviceIdSchema.safeParse(serviceId).success)
    return { etat: "refuse" };
  const secret = getQrSecret();
  if (secret === null) return { etat: "indisponible" };
  const [autorite, communaute, supabase, entetes] = await Promise.all([
    getActiveChurchAuthority(),
    getCurrentCommunity(),
    getServerSupabase(),
    headers(),
  ]);
  const origine = originFromHost(entetes.get("host"));
  if (autorite === null || communaute === null || supabase === null || origine === null) {
    return { etat: "refuse" };
  }

  const { data: slug, error } = await supabase.rpc("church_entry_slug", {
    p_church: autorite.eglise.id,
  });
  if (error !== null || typeof slug !== "string") {
    if (error !== null) journaliserErreur("qr.slug_refuse", error, "church_entry_slug");
    return { etat: "refuse" };
  }

  if (serviceId) {
    const { data: service } = await supabase
      .from("services")
      .select("id")
      .eq("id", serviceId)
      .eq("church_id", autorite.eglise.id)
      .is("archived_at", null)
      .maybeSingle();
    const { data: modules } = await supabase.rpc("church_modules", {
      p_church: autorite.eglise.id,
    });
    if (!service || !(modules ?? []).some((m) => m.module_key === "presences" && m.enabled))
      return { etat: "refuse" };
  }
  const maintenant = Date.now();
  const fenetre = qrWindow(maintenant);
  const jeton = await qrToken(
    secret,
    { community: communaute.id, slug, service: serviceId },
    fenetre,
  );
  const svg = await QRCode.toString(
    `${origine}/c/${slug}?t=${jeton}${serviceId ? `&service=${serviceId}` : ""}`,
    {
      type: "svg",
      margin: 2,
      errorCorrectionLevel: "M",
    },
  );
  return {
    etat: "pret",
    image: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    prochainDansMs: (fenetre + 1) * QR_WINDOW_SECONDS * 1000 - maintenant,
  };
}
