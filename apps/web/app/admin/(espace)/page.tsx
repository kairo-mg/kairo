import { douziemes, ecart, hasModule, lireFiltresTableau, type Periode } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { verifierAccesAdmin } from "../../../lib/admin/acces";
import { getActiveChurchAuthority, getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-08, V02-12 · Le tableau de bord de l'administration (planche « tableau »).
// Lot 30 · Pour le pasteur et le super admin, module Présences actif (la base le revérifie : dashboard_kpis) :
//  - V07-05 · les indicateurs clés : présents au dernier culte (visiteurs, enfants, écart avec la moyenne des 4
//    derniers), moyenne de la période et de la précédente, nouveaux venus, dons de la période (s'ils peuvent lire les
//    totaux), fidèles à suivre (module Suivi pastoral) ; la présence par tribu au dernier culte ; les dons par catégorie ;
//  - V07-07 · les filtres dans l'adresse : période (mois, trimestre, année), tribu, type de culte ;
//  - V07-08 · tout vient des agrégats de la base : des nombres, jamais un nom de personne.
// Les graphiques (V07-06) et « À faire cette semaine » (V07-10) arrivent au lot 31. Les autres rôles gardent l'accueil.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.accueil");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

// Les largeurs de barre de l'échelle Tailwind (règle 10 : jamais de style=), en douzièmes
const LARGEURS = [
  "w-0",
  "w-1/12",
  "w-2/12",
  "w-3/12",
  "w-4/12",
  "w-5/12",
  "w-6/12",
  "w-7/12",
  "w-8/12",
  "w-9/12",
  "w-10/12",
  "w-11/12",
  "w-full",
] as const;
function Barre({ part, total }: { part: number; total: number }) {
  return (
    <span aria-hidden="true" className="block h-2 w-full overflow-hidden rounded-full bg-muted">
      <span
        className={`block h-full rounded-full bg-primary ${LARGEURS[douziemes(part, total)]}`}
      />
    </span>
  );
}
const CARTE = "flex min-w-0 flex-col gap-3 rounded-card border border-border bg-card p-5";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const person = await getCurrentPerson();
  if (person === null) redirect("/admin/connexion");
  const [t, acces, autorite, supabase] = await Promise.all([
    getTranslations("admin.accueil"),
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getServerSupabase(),
  ]);
  const accueil = (
    <>
      <h1 className="text-display font-semibold text-foreground">{t("titre")}</h1>
      <section className="rounded-card border border-border bg-card p-6">
        <p className="text-item leading-normal text-muted-foreground">
          {t("texte", { prenom: person.firstName })}
        </p>
      </section>
    </>
  );
  const pasteurOuAdmin =
    autorite?.isSuperAdmin === true || autorite?.roles.includes("pastor") === true;
  if (!acces.ok || supabase === null || !pasteurOuAdmin) return accueil;
  const eglise = acces.eglise;
  const { data: modules } = await supabase.rpc("church_modules", { p_church: eglise.id });
  const actifs = (modules ?? []).filter((m) => m.enabled).map((m) => m.module_key);
  if (!hasModule(actifs, "presences")) return accueil;

  const filtres = lireFiltresTableau(await searchParams);
  const [td, format, { data: kpis }, { data: tribus }, { data: types }, { data: listeTribus }] =
    await Promise.all([
      getTranslations("admin.tableau"),
      getFormatter(),
      supabase.rpc("dashboard_kpis", {
        p_church: eglise.id,
        p_period: filtres.periode,
        p_tribe: filtres.tribu,
        p_service_type: filtres.type,
      }),
      supabase.rpc("dashboard_tribes", { p_church: eglise.id, p_service_type: filtres.type }),
      supabase
        .from("service_types")
        .select("id,name")
        .eq("church_id", eglise.id)
        .is("archived_at", null)
        .order("name"),
      supabase
        .from("tribes")
        .select("id,name")
        .eq("church_id", eglise.id)
        .is("archived_at", null)
        .order("name"),
    ]);
  const k = kpis?.[0];
  const { data: categories } =
    k && k.donations_cents !== null
      ? await supabase.rpc("donation_totals", {
          p_church: eglise.id,
          p_from: k.period_from,
          p_to: k.period_to,
        })
      : { data: null };

  const montant = (cents: number, devise: string) =>
    format.number(cents / 100, {
      style: "currency",
      currency: devise,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: 0,
    });
  const nombre = (v: number | null | undefined) =>
    v === null || v === undefined ? td("sansDonnee") : format.number(v);
  const signe = (v: number | null) => (v === null ? null : v > 0 ? `+${v}` : `${v}`);
  // Les liens de période gardent les autres filtres
  const lien = (periode: Periode) => {
    const params = new URLSearchParams({ periode });
    if (filtres.tribu) params.set("tribu", filtres.tribu);
    if (filtres.type) params.set("type", filtres.type);
    return `/admin?${params.toString()}`;
  };
  const ecartMoyenne = signe(ecart(k?.last_present, k?.avg_last_4));
  const ecartArrivees = signe(ecart(k?.newcomers, k?.previous_newcomers));
  const totalDons = (categories ?? []).reduce((s, c) => s + Number(c.total_cents), 0);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-display font-semibold text-foreground">{td("titre")}</h1>
          <p className="text-small text-muted-foreground">
            {k?.last_service_at
              ? td("dernierCulte", {
                  date: format.dateTime(new Date(k.last_service_at), {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: eglise.timezone,
                  }),
                  titre: k.last_service_title ?? "",
                })
              : td("aucunCulte")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label={td("periode")} className="flex gap-1 rounded-xl bg-muted p-1">
            {(["month", "quarter", "year"] as const).map((p) => (
              <Link
                key={p}
                href={lien(p)}
                aria-current={filtres.periode === p ? "page" : undefined}
                className={`inline-flex min-h-button items-center rounded-lg px-4 text-small font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                  filtres.periode === p
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground"
                }`}
              >
                {td(`periodes.${p}`)}
              </Link>
            ))}
          </nav>
          <Link
            href="/admin/exports"
            className="inline-flex min-h-button items-center gap-2 rounded-lg border border-border bg-card px-4 text-small font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="download" className="size-4.5" />
            {td("exporter")}
          </Link>
        </div>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3" aria-label={td("filtres")}>
        <input type="hidden" name="periode" value={filtres.periode} />
        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
          {td("tribu")}
          <select
            name="tribu"
            defaultValue={filtres.tribu ?? ""}
            className="h-button min-w-48 rounded-lg border border-input bg-card px-3 text-copy font-normal"
          >
            <option value="">{td("toutesTribus")}</option>
            {(listeTribus ?? []).map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
          {td("type")}
          <select
            name="type"
            defaultValue={filtres.type ?? ""}
            className="h-button min-w-48 rounded-lg border border-input bg-card px-3 text-copy font-normal"
          >
            <option value="">{td("tousCultes")}</option>
            {(types ?? []).map((ty) => (
              <option key={ty.id} value={ty.id}>
                {ty.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex min-h-button items-center rounded-lg bg-primary px-4 text-small font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {td("appliquer")}
        </button>
      </form>

      <section aria-label={td("indicateurs")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className={CARTE}>
          <span className="text-small text-muted-foreground">{td("presents")}</span>
          <span className="text-display font-semibold text-foreground tabular-nums">
            {nombre(k?.last_present)}
          </span>
          {ecartMoyenne !== null && (
            <span className="text-small font-semibold text-primary">
              {td("ecartMoyenne", { ecart: ecartMoyenne })}
            </span>
          )}
          {!filtres.tribu && k?.last_present !== null && k?.last_present !== undefined && (
            <span className="text-meta text-muted-foreground">
              {td("dont", { visiteurs: k.last_visitors ?? 0, enfants: k.last_children ?? 0 })}
            </span>
          )}
        </div>
        <div className={CARTE}>
          <span className="text-small text-muted-foreground">{td("moyenne4")}</span>
          <span className="text-display font-semibold text-foreground tabular-nums">
            {nombre(k?.avg_last_4)}
          </span>
          <span className="text-small text-muted-foreground">
            {td("moyennePeriode", {
              periode: td(`periodes.${filtres.periode}`),
              moyenne: nombre(k?.period_avg),
            })}
          </span>
        </div>
        <div className={CARTE}>
          <span className="text-small text-muted-foreground">{td("nouveaux")}</span>
          <span className="text-display font-semibold text-foreground tabular-nums">
            {nombre(k?.newcomers)}
          </span>
          {ecartArrivees !== null && (
            <span className="text-small font-semibold text-primary">
              {td("ecartPrecedente", { ecart: ecartArrivees })}
            </span>
          )}
        </div>
        {k?.donations_cents !== null && k?.donations_cents !== undefined && (
          <div className={CARTE}>
            <span className="text-small text-muted-foreground">{td("dons")}</span>
            <span className="text-display font-semibold text-foreground tabular-nums">
              {k.currency
                ? montant(Number(k.donations_cents), k.currency)
                : nombre(Number(k.donations_cents))}
            </span>
            <span className="text-small text-muted-foreground">
              {td("categories", { count: k.donation_categories ?? 0 })}
            </span>
          </div>
        )}
        {k?.to_follow !== null && k?.to_follow !== undefined && (
          <Link
            href="/admin/suivi"
            className={`${CARTE} border-warning focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
          >
            <span className="text-small text-muted-foreground">{td("aSuivre")}</span>
            <span className="text-display font-semibold text-foreground tabular-nums">
              {nombre(k.to_follow)}
            </span>
            <span className="text-small text-muted-foreground">
              {td("aAppeler", { count: k.to_call ?? 0 })}
            </span>
          </Link>
        )}
      </section>

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
        <section className={CARTE} aria-labelledby="tableau-tribus">
          <h2 id="tableau-tribus" className="text-title font-semibold text-foreground">
            {td("parTribu")}
          </h2>
          {(tribus ?? []).length === 0 ? (
            <p className="text-small text-muted-foreground">{td("aucuneTribu")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {(tribus ?? []).map((tr) => (
                <li key={tr.tribe_id} className="flex flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-2 text-copy">
                    <span className="text-foreground">{tr.tribe_name}</span>
                    <span className="tabular-nums">
                      {td("surMembres", { presents: tr.present, membres: tr.members })}
                    </span>
                  </span>
                  <Barre part={tr.present} total={tr.members} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {categories !== null && (
          <section className={CARTE} aria-labelledby="tableau-dons">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="tableau-dons" className="text-title font-semibold text-foreground">
                {td("donsParCategorie")}
              </h2>
              <Link href="/admin/dons" className="text-small font-semibold text-primary">
                {td("voirRegistre")}
              </Link>
            </div>
            {(categories ?? []).length === 0 ? (
              <p className="text-small text-muted-foreground">{td("aucunDon")}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {(categories ?? []).map((c) => (
                  <li key={`${c.category_id}-${c.currency}`} className="flex flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-2 text-copy">
                      <span className="text-foreground">{c.category_name}</span>
                      <span className="font-semibold tabular-nums">
                        {montant(Number(c.total_cents), c.currency)}
                      </span>
                    </span>
                    <Barre part={Number(c.total_cents)} total={totalDons} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
