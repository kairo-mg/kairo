"use server";

import { messageIdSchema } from "@kairo/core";
import { journaliserErreur } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";

// V06-09 · Ouvrir un message le marque comme lu, avec sa notification. Identifiant validé par Zod (règle 4) ; la base
// ne touche que la ligne de la personne connectée (mark_message_read).
export async function marquerMessageLu(id: string): Promise<boolean> {
  const message = messageIdSchema.safeParse(id);
  if (!message.success) return false;
  const supabase = await getServerSupabase();
  if (supabase === null) return false;
  const { error } = await supabase.rpc("mark_message_read", { p_message: message.data });
  if (error !== null) {
    journaliserErreur("messages.lecture_refusee", error, "mark_message_read");
    return false;
  }
  return true;
}
