import { programmeIcs, serviceIdSchema } from "@kairo/core";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V06-15 · « Ajouter au calendrier » : le fichier .ics d'UN programme, que le téléphone ouvre dans son calendrier.
// Lu avec la session de la personne : la RLS des cultes (can_read_service) ne rend que les programmes qui la concernent ;
// sinon, une page introuvable (rien ne dit qu'un programme existe). Jamais mis en cache par un intermédiaire.
export async function GET(_requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = serviceIdSchema.safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404 });
  const supabase = await getServerSupabase();
  if (supabase === null) return new Response(null, { status: 503 });
  const { data } = await supabase
    .from("services")
    .select("id,title,starts_at,ends_at,location")
    .eq("id", id.data)
    .is("archived_at", null)
    .maybeSingle();
  if (data === null) return new Response(null, { status: 404 });
  const corps = programmeIcs({
    uid: `${data.id}@kairo`,
    title: data.title,
    startsAt: data.starts_at,
    endsAt: data.ends_at,
    location: data.location,
    maintenant: new Date(),
  });
  return new Response(corps, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="programme.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
