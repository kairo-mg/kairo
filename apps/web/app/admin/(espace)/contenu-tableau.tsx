import {
  douziemes,
  ecart,
  tableauDeBordSchema,
  type FiltresTableau,
  type Periode,
} from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import type { AdminChurch } from "../../../lib/auth";
import { aFaireDeLaSemaine } from "../../../lib/admin/a-faire";
import { journaliserErreur } from "../../../lib/journal";
import { getServerSupabase } from "../../../lib/supabase/server";
import { AFaire } from "./a-faire";
import { GraphiqueBarres, GraphiqueLignes, type Point } from "./graphiques";

// Lot P6 · Le contenu du tableau de bord (V07-05 à V07-10), rendu sous <Suspense> par page.tsx, APRÈS les
// vérifications d'accès : ce composant ne redirige jamais. Ses données arrivent en UN appel (admin_dashboard, mêmes
// chiffres que les fonctions des lots 30 et 31) et « À faire » est la lecture déjà faite par le gabarit (cache de la
// requête). Avant : sept lectures en parallèle, puis les dons par catégorie dans une deuxième étape.
// Une réponse refusée ou d'une forme inattendue : des cases « sans donnée », jamais un chiffre faux.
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
const CARTE = "flex min-w-0 flex-col gap-2.5 rounded-card border border-card-line bg-card p-5";
// Une carte d'indicateur : 14 × 16 px de marge, comme .kx .kpi de la planche
const INDICATEUR =
  "flex min-w-0 flex-col gap-1 rounded-card border border-card-line bg-card px-4 py-3.5";

export async function ContenuTableau({
  eglise,
  filtres,
}: {
  eglise: AdminChurch;
  filtres: FiltresTableau;
}) {
  const supabase = await getServerSupabase();
  const [td, format, reponse, aFaire] = await Promise.all([
    getTranslations("admin.tableau"),
    getFormatter(),
    supabase === null
      ? null
      : supabase.rpc("admin_dashboard", {
          p_church: eglise.id,
          p_period: filtres.periode,
          ...(filtres.tribu ? { p_tribe: filtres.tribu } : {}),
          ...(filtres.type ? { p_service_type: filtres.type } : {}),
        }),
    aFaireDeLaSemaine(eglise.id),
  ]);
  if (reponse?.error)
    journaliserErreur("admin.tableau_illisible", reponse.error, "admin_dashboard");
  const lu = tableauDeBordSchema.nullable().safeParse(reponse?.data ?? null);
  if (!lu.success)
    journaliserErreur("admin.tableau_illisible", { code: "forme" }, "admin_dashboard");
  const tableau = lu.success ? lu.data : null;
  const k = tableau?.kpis ?? undefined;
  const tribus = tableau?.tribes ?? [];
  const types = tableau?.service_type_options ?? [];
  const listeTribus = tableau?.tribe_options ?? [];
  const semaines = tableau?.weekly ?? [];
  const mois = tableau?.monthly ?? [];
  const categories = tableau?.donation_categories ?? null;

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
  const jourCourt = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const moisCourt = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), { month: "short", timeZone: "UTC" });
  const pointsSemaines: Point[] = semaines.map((w) => ({
    libelle: jourCourt(w.week_end),
    valeur: w.average,
    precedent: w.last_year_average,
  }));
  const pointsArrivees: Point[] = mois.map((m) => ({
    libelle: moisCourt(m.month),
    valeur: m.newcomers,
    precedent: m.last_year_newcomers,
  }));
  const deviseDons = mois.find((m) => m.currency !== null)?.currency ?? null;
  const pointsDons: Point[] = mois.map((m) => ({
    libelle: moisCourt(m.month),
    valeur: m.donations_cents === null ? null : Number(m.donations_cents) / 100,
    precedent:
      m.last_year_donations_cents === null ? null : Number(m.last_year_donations_cents) / 100,
  }));
  const ecartMoyenne = signe(ecart(k?.last_present, k?.avg_last_4));
  const ecartArrivees = signe(ecart(k?.newcomers, k?.previous_newcomers));
  const totalDons = (categories ?? []).reduce((s, c) => s + Number(c.total_cents), 0);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-display font-medium text-foreground">{td("titre")}</h1>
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
                prefetch={false}
                key={p}
                href={lien(p)}
                aria-current={filtres.periode === p ? "page" : undefined}
                className={`inline-flex min-h-button items-center rounded-lg px-4 text-small font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                  filtres.periode === p ? "bg-card text-foreground shadow-sm" : "text-zinc-700"
                }`}
              >
                {td(`periodes.${p}`)}
              </Link>
            ))}
          </nav>
          <Link
            prefetch={false}
            href="/admin/exports"
            data-touche="contour"
            className="inline-flex min-h-button items-center gap-2 rounded-button border border-border bg-card px-4 text-small font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="download" className="size-4.5" />
            {td("exporter")}
          </Link>
        </div>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3" aria-label={td("filtres")}>
        <input type="hidden" name="periode" value={filtres.periode} />
        <label className="flex flex-col gap-1.5 text-meta font-medium text-foreground">
          {td("tribu")}
          <select
            name="tribu"
            defaultValue={filtres.tribu ?? ""}
            className="h-button min-w-48 rounded-lg border border-input bg-card px-3 text-copy font-normal"
          >
            <option value="">{td("toutesTribus")}</option>
            {listeTribus.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-meta font-medium text-foreground">
          {td("type")}
          <select
            name="type"
            defaultValue={filtres.type ?? ""}
            className="h-button min-w-48 rounded-lg border border-input bg-card px-3 text-copy font-normal"
          >
            <option value="">{td("tousCultes")}</option>
            {types.map((ty) => (
              <option key={ty.id} value={ty.id}>
                {ty.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          data-touche="contour"
          className="inline-flex min-h-button items-center rounded-button border border-border bg-card px-4 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {td("appliquer")}
        </button>
      </form>

      {aFaire && <AFaire todo={aFaire} />}

      <section aria-label={td("indicateurs")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className={INDICATEUR}>
          <span className="text-small text-muted-foreground">{td("presents")}</span>
          <span className="text-display font-medium text-foreground tabular-nums">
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
        <div className={INDICATEUR}>
          <span className="text-small text-muted-foreground">{td("moyenne4")}</span>
          <span className="text-display font-medium text-foreground tabular-nums">
            {nombre(k?.avg_last_4)}
          </span>
          <span className="text-small text-muted-foreground">
            {td("moyennePeriode", {
              periode: td(`periodes.${filtres.periode}`),
              moyenne: nombre(k?.period_avg),
            })}
          </span>
        </div>
        <div className={INDICATEUR}>
          <span className="text-small text-muted-foreground">{td("nouveaux")}</span>
          <span className="text-display font-medium text-foreground tabular-nums">
            {nombre(k?.newcomers)}
          </span>
          {ecartArrivees !== null && (
            <span className="text-small font-semibold text-primary">
              {td("ecartPrecedente", { ecart: ecartArrivees })}
            </span>
          )}
        </div>
        {k?.donations_cents !== null && k?.donations_cents !== undefined && (
          <div className={INDICATEUR}>
            <span className="text-small text-muted-foreground">{td("dons")}</span>
            <span className="text-display font-medium text-foreground tabular-nums">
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
            prefetch={false}
            href="/admin/suivi"
            className={`${INDICATEUR} border-orange-300 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
          >
            <span className="text-small text-orange-800">{td("aSuivre")}</span>
            <span className="text-display font-medium text-orange-800 tabular-nums">
              {nombre(k.to_follow)}
            </span>
            <span className="text-small text-orange-800">
              {td("aAppeler", { count: k.to_call ?? 0 })}
            </span>
          </Link>
        )}
      </section>

      {/* Comme la planche : les présences sur deux tiers et les dons à côté, puis trois cartes. Sans les dons (module
          inactif ou rôle sans accès), la carte des tribus prend la colonne de droite. */}
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-3">
        <section className={`${CARTE} lg:col-span-2`} aria-labelledby="tableau-graphique-presences">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="tableau-graphique-presences"
              className="text-title font-semibold text-foreground"
            >
              {td("graphiques.presences.titre")}
            </h2>
            <span className="text-small text-muted-foreground">
              {td("graphiques.presences.periode")}
            </span>
          </div>
          <GraphiqueLignes
            titre={td("graphiques.presences.titre")}
            description={td("graphiques.presences.description")}
            colonnes={[
              td("graphiques.semaine"),
              td("graphiques.cetteAnnee"),
              td("graphiques.anPasse"),
            ]}
            points={pointsSemaines}
            format={(v) => format.number(v, { maximumFractionDigits: 1 })}
          />
          <p className="text-meta text-muted-foreground">{td("graphiques.legende")}</p>
        </section>
        {categories !== null && (
          <section className={CARTE} aria-labelledby="tableau-dons">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="tableau-dons" className="text-title font-semibold text-foreground">
                {td("donsParCategorie")}
              </h2>
              <Link
                prefetch={false}
                href="/admin/dons"
                className="-my-3.5 inline-flex min-h-button items-center text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {td("voirRegistre")}
              </Link>
            </div>
            {(categories ?? []).length > 0 && categories?.[0] && (
              <p className="text-display font-semibold text-foreground tabular-nums">
                {montant(totalDons, categories[0].currency)}
              </p>
            )}
            {(categories ?? []).length === 0 ? (
              <p className="text-small text-muted-foreground">{td("aucunDon")}</p>
            ) : (
              <ul className="flex flex-col gap-3.5">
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
        <section
          className={`${CARTE} ${categories === null ? "lg:row-span-2" : ""}`}
          aria-labelledby="tableau-tribus"
        >
          <h2 id="tableau-tribus" className="text-title font-semibold text-foreground">
            {td("parTribu")}
          </h2>
          {tribus.length === 0 ? (
            <p className="text-small text-muted-foreground">{td("aucuneTribu")}</p>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {tribus.map((tr) => (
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
        <section
          className={`${CARTE} ${deviseDons === null ? "lg:col-span-2" : ""}`}
          aria-labelledby="tableau-graphique-arrivees"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="tableau-graphique-arrivees"
              className="text-title font-semibold text-foreground"
            >
              {td("graphiques.arrivees.titre")}
            </h2>
            <span className="text-small text-muted-foreground">{td("graphiques.douzeMois")}</span>
          </div>
          <GraphiqueBarres
            compact={deviseDons !== null}
            titre={td("graphiques.arrivees.titre")}
            description={td("graphiques.arrivees.description")}
            colonnes={[
              td("graphiques.mois"),
              td("graphiques.cetteAnnee"),
              td("graphiques.anPasse"),
            ]}
            points={pointsArrivees}
            format={(v) => format.number(v, { maximumFractionDigits: 1 })}
          />
          <p className="text-meta text-muted-foreground">{td("graphiques.legendeBarres")}</p>
        </section>
        {deviseDons !== null && (
          <section className={CARTE} aria-labelledby="tableau-graphique-dons">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="tableau-graphique-dons" className="text-title font-semibold text-foreground">
                {td("graphiques.dons.titre")}
              </h2>
              <span className="text-small text-muted-foreground">{td("graphiques.douzeMois")}</span>
            </div>
            <GraphiqueBarres
              compact
              titre={td("graphiques.dons.titre")}
              description={td("graphiques.dons.description")}
              colonnes={[
                td("graphiques.mois"),
                td("graphiques.cetteAnnee"),
                td("graphiques.anPasse"),
              ]}
              points={pointsDons}
              format={(v) =>
                format.number(v, {
                  style: "currency",
                  currency: deviseDons,
                  currencyDisplay: "narrowSymbol",
                  notation: "compact",
                })
              }
            />
            <p className="text-meta text-muted-foreground">{td("graphiques.legendeBarres")}</p>
          </section>
        )}
      </div>
    </div>
  );
}
