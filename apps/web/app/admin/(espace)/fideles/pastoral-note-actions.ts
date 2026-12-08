"use server";

import {
  noteLegalHoldSchema,
  pastoralMembershipSchema,
  pastoralNoteSchema,
  pastoralNoteRowSchema,
  type PastoralNote,
} from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getServerSupabase } from "../../../../lib/supabase/server";

export type PastoralNoteResult = { ok: true; notes: PastoralNote[] } | { ok: false };
export async function readPastoralNotes(membershipId: string): Promise<PastoralNoteResult> {
  if (!pastoralMembershipSchema.safeParse(membershipId).success) return { ok: false };
  try {
    const access = await verifierAccesAdmin();
    const db = await getServerSupabase();
    if (!access.ok || !db) return { ok: false };
    const { data, error } = await db.rpc("read_pastoral_notes", { p_membership: membershipId });
    const notes = pastoralNoteRowSchema.array().safeParse(data);
    if (error || !notes.success) return { ok: false };
    return { ok: true, notes: notes.data };
  } catch {
    // Ne jamais journaliser une exception susceptible de contenir une note ou un corps de requête.
    return { ok: false };
  }
}
export async function createPastoralNote(input: unknown): Promise<boolean> {
  const parsed = pastoralNoteSchema.safeParse(input);
  if (!parsed.success) return false;
  try {
    const access = await verifierAccesAdmin();
    const db = await getServerSupabase();
    if (!access.ok || !db) return false;
    const { data, error } = await db.rpc("create_pastoral_note", {
      p_membership: parsed.data.membershipId,
      p_body: parsed.data.body,
    });
    return !error && typeof data === "string";
  } catch {
    return false;
  }
}

// V05-11 · Les notes gardées (conservation légale) et le choix de les garder : le pasteur principal seulement ; la base
// le vérifie (pastoral_note_legal_holds, set_pastoral_note_legal_hold) et le journalise sans le texte.
export async function readNoteHolds(membershipId: string): Promise<string[]> {
  if (!pastoralMembershipSchema.safeParse(membershipId).success) return [];
  try {
    const db = await getServerSupabase();
    if (!db) return [];
    const { data, error } = await db.rpc("pastoral_note_legal_holds", {
      p_membership: membershipId,
    });
    return error ? [] : (data ?? []).map((ligne) => ligne.note_id);
  } catch {
    return [];
  }
}

export async function setNoteHold(input: unknown): Promise<boolean> {
  const parsed = noteLegalHoldSchema.safeParse(input);
  if (!parsed.success) return false;
  try {
    const access = await verifierAccesAdmin();
    const db = await getServerSupabase();
    if (!access.ok || !db) return false;
    const { error } = await db.rpc("set_pastoral_note_legal_hold", {
      p_note: parsed.data.noteId,
      p_hold: parsed.data.garder,
    });
    return !error;
  } catch {
    return false;
  }
}
