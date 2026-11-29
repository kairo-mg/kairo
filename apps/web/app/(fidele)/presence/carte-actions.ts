"use server";

import QRCode from "qrcode";
import { getCurrentCommunity } from "../../../lib/community";
import { egliseDuFidele } from "../../../lib/fidele";
import { journaliserErreur } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";

// Lot E1 · « Ma carte » (planche « presence ») : la base émet le jeton de la carte de l'APPLICATION de la personne
// connectée (my_app_member_card : sa propre appartenance, session active), qui remplace la carte de l'application de
// son autre téléphone, pas la carte imprimée. Aucune entrée : rien à valider (l'église est celle de la personne).
// Le jeton ne quitte le serveur que dans l'image du QR ; il n'est gardé nulle part dans le navigateur.
export type EtatCarte = { etat: "ok"; image: string } | { etat: "erreur" };

export async function obtenirMaCarte(): Promise<EtatCarte> {
  try {
    const [communaute, supabase] = await Promise.all([getCurrentCommunity(), getServerSupabase()]);
    if (communaute === null || supabase === null) return { etat: "erreur" };
    const eglise = await egliseDuFidele(supabase, communaute.id);
    if (eglise === null) return { etat: "erreur" };
    const { data: jeton, error } = await supabase.rpc("my_app_member_card", { p_church: eglise });
    if (error !== null || typeof jeton !== "string") {
      journaliserErreur("presence.carte_refusee", error ?? { code: "vide" }, "my_app_member_card");
      return { etat: "erreur" };
    }
    // Le QR encode uniquement le jeton : ni nom, ni identifiant, ni lien (comme la carte imprimée)
    const svg = await QRCode.toString(jeton, { type: "svg", margin: 4, errorCorrectionLevel: "M" });
    return {
      etat: "ok",
      image: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    };
  } catch {
    return { etat: "erreur" };
  }
}
