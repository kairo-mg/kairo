import type { Programme } from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { agendaDuFidele, FUSEAU_DE_REPLI } from "./fidele";

// Lot 23 · Les programmes d'un fidèle (V06-14, V06-15) : ceux de toute l'église et ceux de SES groupes (tribu,
// départements). La RLS des cultes (can_read_service) protège déjà les données ; le filtre retire en plus ce qu'un
// responsable ou l'accueil peut lire par son rôle mais qui ne le concerne pas comme fidèle.
// Lot P2 (suite) · P2-05 · Tout vient de fidele_agenda en UN appel (avant : le module et le fuseau, puis
// l'appartenance, puis quatre lectures : trois allers-retours à la suite). La règle est la même, dans la fonction SQL.

export type ProgrammeAffiche = Programme & { groupe: string | null };

export type AgendaAffiche = { timeZone: string; actif: boolean; programmes: ProgrammeAffiche[] };

// L'agenda d'un fidèle entre deux instants. Sans réponse lisible (pas d'église, erreur) : un agenda vide, à l'heure de
// repli, comme avant quand le module ou le fuseau manquaient.
export async function agendaAffiche(
  supabase: SessionClient,
  communityId: string,
  de: Date,
  a: Date,
): Promise<AgendaAffiche> {
  const ecran = await agendaDuFidele(supabase, communityId, de, a);
  if (ecran === null || ecran.church === null) {
    return { timeZone: FUSEAU_DE_REPLI, actif: false, programmes: [] };
  }
  return {
    timeZone: ecran.church.timezone,
    actif: ecran.agenda,
    programmes: ecran.services.map((s) => ({
      id: s.id,
      title: s.title,
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      location: s.location,
      audience: s.audience,
      audienceId: s.audience_id,
      groupe: s.group_name,
    })),
  };
}
