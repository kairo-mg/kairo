import type { Programme } from "@kairo/core";
import type { SessionClient } from "@kairo/db";

// Lot 23 · Les programmes d'un fidèle (V06-14, V06-15) : ceux de toute l'église et ceux de SES groupes (tribu,
// départements). La RLS des cultes (can_read_service) protège déjà les données ; ce filtre retire en plus ce qu'un
// responsable ou l'accueil peut lire par son rôle mais qui ne le concerne pas comme fidèle.

export type ProgrammeAffiche = Programme & { groupe: string | null };

// Le fuseau de l'église (verse_of_the_day le rend avec le verset, comme pour l'accueil) ; UTC à défaut
export async function fuseauDeLEglise(supabase: SessionClient, eglise: string): Promise<string> {
  const { data } = await supabase.rpc("verse_of_the_day", { p_church: eglise });
  return data?.[0]?.timezone ?? "UTC";
}

export async function programmesDuFidele(
  supabase: SessionClient,
  personId: string,
  eglise: string,
  de: Date,
  a: Date,
): Promise<ProgrammeAffiche[]> {
  const { data: appartenance } = await supabase
    .from("memberships")
    .select("id")
    .eq("church_id", eglise)
    .eq("person_id", personId)
    .is("archived_at", null)
    .maybeSingle();
  if (appartenance === null) return [];
  const [{ data: groupes }, { data: services }, { data: tribus }, { data: departements }] =
    await Promise.all([
      supabase
        .from("group_members")
        .select("group_id")
        .eq("membership_id", appartenance.id)
        .eq("status", "active"),
      supabase
        .from("services")
        .select("id,title,starts_at,ends_at,location,audience,audience_id")
        .eq("church_id", eglise)
        .is("archived_at", null)
        .gte("ends_at", de.toISOString())
        .lt("starts_at", a.toISOString())
        .order("starts_at")
        .limit(300),
      supabase.from("tribes").select("id,name").eq("church_id", eglise),
      supabase.from("departments").select("id,name").eq("church_id", eglise),
    ]);
  const miens = new Set((groupes ?? []).map((g) => g.group_id));
  const noms = new Map([...(tribus ?? []), ...(departements ?? [])].map((g) => [g.id, g.name]));
  return (services ?? [])
    .filter((s) => s.audience === "church" || (s.audience_id !== null && miens.has(s.audience_id)))
    .map((s) => ({
      id: s.id,
      title: s.title,
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      location: s.location,
      audience: s.audience as Programme["audience"],
      audienceId: s.audience_id,
      groupe: s.audience_id ? (noms.get(s.audience_id) ?? null) : null,
    }));
}
