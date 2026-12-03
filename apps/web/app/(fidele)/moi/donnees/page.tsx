import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { appartenanceDuFideleConnecte, fuseauDeLEgliseDuFidele } from "../../../../lib/fidele";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V06-26 · « Mes données » (Loi 25, droit d'accès) : un résumé lisible de ce que l'église conserve sur la personne, et
// le fichier complet (JSON) à télécharger. Les notes et visites pastorales n'y sont pas : elles appartiennent à
// l'église (fiche V06-26, à valider avec le juriste) ; la page le dit.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.donnees");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

type Export = {
  person?: {
    first_name: string;
    last_name: string;
    email: string | null;
    phone: string | null;
    birth_date: string | null;
  };
  memberships?: { church: string; status: string; joined_at: string; consent_at: string | null }[];
  groups?: { type: string; name: string; status: string }[];
  attendances?: { church: string; service: string; starts_at: string }[];
  absence_notices?: unknown[];
  messages_received?: unknown[];
  saved_items?: unknown[];
  devices?: number;
};

export default async function DonneesPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.donnees"),
    getFormatter(),
    getServerSupabase(),
  ]);
  if (supabase === null) notFound();
  // Les données et le fuseau de SON église (pour les dates d'appartenance) en même temps
  const [{ data }, { timeZone }] = await Promise.all([
    supabase.rpc("my_data_export", { p_community: community.id }),
    fuseauDeLEgliseDuFidele(supabase, community.id),
  ]);
  if (data === null) notFound();
  const d = data as Export;
  // Un instant (date d'appartenance) : au fuseau de l'église. Une date civile (naissance) : lue en UTC, à midi, pour ne
  // jamais glisser d'un jour.
  const date = (iso: string, fuseau: string = timeZone) =>
    format.dateTime(new Date(iso), {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: fuseau,
    });
  const presences = d.attendances ?? [];
  const lignes: [string, string][] = [
    [t("nom"), `${d.person?.first_name ?? ""} ${d.person?.last_name ?? ""}`],
    [t("courriel"), d.person?.email ?? t("aucun")],
    [t("telephone"), d.person?.phone ?? t("aucun")],
    [
      t("naissance"),
      d.person?.birth_date ? date(`${d.person.birth_date}T12:00:00Z`, "UTC") : t("aucun"),
    ],
    ...(d.memberships ?? []).map((m): [string, string] => [
      m.church,
      t("appartenance", { depuis: date(m.joined_at) }),
    ]),
    [
      t("groupes"),
      (d.groups ?? [])
        .filter((g) => g.status === "active")
        .map((g) => g.name)
        .join(", ") || t("aucun"),
    ],
    [t("presences"), t("nombre", { count: presences.length })],
    [t("absences"), t("nombre", { count: (d.absence_notices ?? []).length })],
    [t("messages"), t("nombre", { count: (d.messages_received ?? []).length })],
    [t("enregistres"), t("nombre", { count: (d.saved_items ?? []).length })],
    [t("appareils"), t("nombre", { count: d.devices ?? 0 })],
  ];

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <header className="flex items-center gap-2.5 pt-4">
          <Link
            href="/moi/reglages"
            aria-label={t("retour")}
            className="flex size-button shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="chevron-left" className="size-5" />
          </Link>
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
        </header>
        <p className="text-copy text-foreground">{t("intro", { eglise: community.name })}</p>
        <section
          aria-labelledby="donnees-resume"
          className="flex flex-col gap-2 rounded-card border border-card-line bg-card p-4"
        >
          <h2 id="donnees-resume" className="text-title font-bold text-foreground">
            {t("resume")}
          </h2>
          <dl className="flex flex-col divide-y divide-border">
            {lignes.map(([cle, valeur], i) => (
              <div key={`${cle}-${i}`} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-small text-muted-foreground">{cle}</dt>
                <dd className="text-right text-copy font-medium text-foreground">{valeur}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="text-small text-muted-foreground">{t("exclus")}</p>
        <a
          href="/moi/donnees/fichier"
          download
          className="inline-flex min-h-button items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Icon name="download" className="size-5" />
          {t("telecharger")}
        </a>
      </main>
    </>
  );
}
