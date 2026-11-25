import { NextResponse } from "next/server";
import { getCurrentCommunity } from "../../../../../lib/community";
import { journaliser, journaliserErreur } from "../../../../../lib/journal";
import { getServerSupabase } from "../../../../../lib/supabase/server";

// V06-26 · Télécharger mes données (Loi 25, droit d'accès) : un fichier JSON de tout ce qui concerne la personne
// connectée, sauf les notes et visites pastorales (my_data_export, la base décide). Jamais gardé en cache, jamais le
// contenu dans le journal.
export async function GET() {
  const [supabase, communaute] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || communaute === null) return new NextResponse(null, { status: 404 });
  const { data, error } = await supabase.rpc("my_data_export", { p_community: communaute.id });
  if (error !== null) {
    journaliserErreur("moi.export_refuse", error, "my_data_export");
    return new NextResponse(null, { status: 500 });
  }
  if (data === null) return new NextResponse(null, { status: 404 });
  journaliser("moi.export_fait");
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mes-donnees-${communaute.slug}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
