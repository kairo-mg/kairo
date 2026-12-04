import {
  attendanceSummarySchema,
  getPublicStorageUrl,
  hasModule,
  serviceIdSchema,
} from "@kairo/core";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getActiveChurchAuthority, getAdminContext } from "../../../../../lib/auth";
import { getCurrentCommunity } from "../../../../../lib/community";
import { getServerSupabase } from "../../../../../lib/supabase/server";
import { BornePointage } from "./borne-pointage";

// Lot D4 · La borne d'accueil en plein écran (planche « pointage », tablette). Mêmes vérifications que le pointage
// (accueil, pasteur, super admin ; module Présences) ; la base revérifie tout (offline_attendance_directory : rôle,
// module, session active). Le culte vient de l'adresse (?culte=), sinon le premier culte à pointer.
export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([getCurrentCommunity(), getTranslations("admin.borne")]);
  return {
    title: `${t("titreOnglet")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function BornePage({
  searchParams,
}: {
  searchParams: Promise<{ culte?: string }>;
}) {
  const [autorite, contexte, db, params, community] = await Promise.all([
    getActiveChurchAuthority(),
    getAdminContext(),
    getServerSupabase(),
    searchParams,
    getCurrentCommunity(),
  ]);
  if (!autorite || !contexte || !db) redirect("/admin/connexion");
  if (
    !autorite.isSuperAdmin &&
    !autorite.roles.some((role) => role === "pastor" || role === "welcome")
  )
    notFound();
  if (!hasModule(contexte.modules, "presences")) notFound();
  const demande = params.culte ? serviceIdSchema.safeParse(params.culte) : null;
  if (demande && !demande.success) notFound();

  const [t, format, { data: cultes }] = await Promise.all([
    getTranslations("admin.borne"),
    getFormatter(),
    db.rpc("attendance_services", { p_church: autorite.eglise.id }),
  ]);
  const culte =
    (cultes ?? []).find((c) => c.id === demande?.data) ?? (demande ? undefined : cultes?.[0]);
  if (!culte) {
    return (
      <div className="flex flex-col items-start gap-3">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("titreOnglet")}</h1>
          <p className="text-copy text-muted-foreground">{t("aucunCulte")}</p>
        </div>
        <Link
          prefetch={false}
          href="/admin/pointage"
          className="inline-flex min-h-button items-center text-small font-semibold text-primary underline"
        >
          {t("quitter")}
        </Link>
      </div>
    );
  }
  const [{ data: personnes }, { data: resume }] = await Promise.all([
    db.rpc("offline_attendance_directory", { p_church: autorite.eglise.id, p_service: culte.id }),
    db.rpc("attendance_summary", { p_church: autorite.eglise.id, p_service: culte.id }),
  ]);
  const liste = (personnes ?? [])
    .map((p) => ({
      person_id: p.person_id,
      first_name: p.first_name,
      last_name: p.last_name,
      present: p.present,
    }))
    .sort((a, b) =>
      `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`, "fr"),
    );
  const resumeLu = attendanceSummarySchema.safeParse(resume);
  const presents = resumeLu.success ? resumeLu.data.total : liste.filter((p) => p.present).length;
  // Planche : « dont 6 visiteurs · 14 enfants » sous le compteur, quand le résumé est lu
  const detail = resumeLu.success
    ? t("detail", { visiteurs: resumeLu.data.visitors, enfants: resumeLu.data.children })
    : null;
  // Règle 9 : l'adresse du logo se construit par packages/core ; jamais en dur
  const logo = community?.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const quand = format.dateTime(new Date(culte.starts_at), {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    timeZone: autorite.eglise.timezone,
  });

  return (
    <BornePointage
      key={culte.id}
      serviceId={culte.id}
      titre={t("titre", { culte: culte.title })}
      sousTitre={`${autorite.eglise.name} · ${quand}`}
      personnes={liste}
      presents={presents}
      detail={detail}
      logo={logo}
    />
  );
}
