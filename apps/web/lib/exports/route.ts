import { originFromHost, periodeSchema } from "@kairo/core";
import { getTranslations } from "next-intl/server";
import { NextResponse, type NextRequest } from "next/server";
import { verifierAccesAdmin } from "../admin/acces";
import { journaliserErreur } from "../journal";
import { getServerSupabaseLong } from "../supabase/server";
import { classeurDons, classeurPresences, type LigneDon, type LignePresence } from "./excel";

// V07-09 · Un export Excel : un formulaire POST (jamais un simple lien : un export est journalisé, il ne doit pas
// partir d'une page d'un autre site, d'où la vérification de l'origine, comme la déconnexion), la période validée par
// Zod, puis la fonction d'export de la base, qui vérifie les droits et JOURNALISE l'export avant de rendre les lignes.
// Le fichier est fabriqué par le serveur et jamais gardé en cache. Rien de son contenu ne va au journal de l'application.
export async function exporter(request: NextRequest, type: "presences" | "dons") {
  const attendue = originFromHost(request.headers.get("host"));
  if (attendue === null || request.headers.get("origin") !== attendue) {
    return new NextResponse(null, { status: 403 });
  }
  const formulaire = await request.formData().catch(() => null);
  const periode = periodeSchema.safeParse({ du: formulaire?.get("du"), au: formulaire?.get("au") });
  if (!periode.success) return new NextResponse(null, { status: 400 });
  // Le client au délai de 15 secondes (EXPORT_TIMEOUT_MS) : l'export d'une année peut dépasser les 3 s par défaut
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabaseLong()]);
  if (!acces.ok || supabase === null) return new NextResponse(null, { status: 404 });
  const parametres = { p_church: acces.eglise.id, p_from: periode.data.du, p_to: periode.data.au };
  const { data, error } =
    type === "presences"
      ? await supabase.rpc("export_attendances", parametres)
      : await supabase.rpc("export_donations", parametres);
  if (error !== null) {
    journaliserErreur(
      `exports.${type}_refuse`,
      error,
      type === "presences" ? "export_attendances" : "export_donations",
    );
    return new NextResponse(null, { status: error.code === "42501" ? 404 : 400 });
  }
  const traduire = await getTranslations("admin.exports.fichier");
  const t = (cle: string) => traduire(cle as never);
  const fichier =
    type === "presences"
      ? await classeurPresences((data ?? []) as LignePresence[], t, acces.eglise.timezone)
      : await classeurDons((data ?? []) as LigneDon[], t);
  return new NextResponse(new Uint8Array(fichier), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${type}-${periode.data.du}-${periode.data.au}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
