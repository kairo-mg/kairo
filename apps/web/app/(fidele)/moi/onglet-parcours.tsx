import { prochaineEtape, type EtatSemaine } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { getServerSupabase } from "../../../lib/supabase/server";

// V06-22 · Le parcours (planche « fiche », onglet Parcours) : le mois en bref (présences des dimanches passés du mois,
// semaines de suite, versets gardés), les 12 dernières semaines, la prochaine étape suggérée selon le statut (cahier
// 4.18). Tout est calculé par la base pour la personne connectée (my_journey, my_streak). Privé.
const CASE: Record<EtatSemaine, string> = {
  present: "bg-primary",
  pending: "border-2 border-warning bg-card",
  excused: "bg-warning/30",
  none: "bg-muted",
  absent: "bg-muted",
};
const LIENS: Record<string, string | null> = {
  department: "/eglise",
  tribe: null,
  integration: null,
  baptism: null,
  commitment: null,
};

export async function OngletParcours({ eglise }: { eglise: string }) {
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.moi.parcours"),
    getFormatter(),
    getServerSupabase(),
  ]);
  if (supabase === null) return null;
  const [{ data: parcours }, { data: series }] = await Promise.all([
    supabase.rpc("my_journey", { p_church: eglise }),
    supabase.rpc("my_streak", { p_church: eglise }),
  ]);
  const p = parcours?.[0];
  if (p === undefined)
    return <p className="text-copy text-muted-foreground">{t("indisponible")}</p>;
  const serie = series?.[0] ?? null;
  const semaines = (p.last_weeks ?? []) as EtatSemaine[];
  const fins = p.last_week_ends ?? [];
  const jour = (date: string) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const mois = format.dateTime(new Date(`${p.month_start}T00:00:00Z`), {
    month: "long",
    timeZone: "UTC",
  });
  const etape = prochaineEtape({
    statut: p.status,
    aUneTribu: p.has_tribe,
    departements: p.departments,
    exigences: Array.isArray(p.requirements) ? (p.requirements as string[]) : [],
    faites: p.completed_steps ?? [],
  });
  const lien = etape ? (LIENS[etape] ?? null) : null;

  return (
    <>
      <section
        aria-labelledby="parcours-mois"
        className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2
            id="parcours-mois"
            className="text-title font-bold text-foreground first-letter:uppercase"
          >
            {t("enBref", { mois })}
          </h2>
          <span className="text-meta text-muted-foreground">
            {t("dimanches", { count: p.month_sundays })}
          </span>
        </div>
        <dl className="grid grid-cols-3 divide-x divide-border">
          <div className="flex flex-col gap-0.5 pr-3">
            <dt className="order-2 text-meta text-muted-foreground">{t("presences")}</dt>
            <dd className="order-1 text-display font-extrabold text-foreground tabular-nums">
              {/* Lot V1 · « 2/4 » : le total en plus petit et plus discret (planche) */}
              {p.month_presences}
              <span className="text-copy font-semibold text-muted-foreground">
                {t("surTotal", { total: p.month_sundays })}
              </span>
            </dd>
          </div>
          {serie !== null && (
            <div className="flex flex-col gap-0.5 px-3">
              <dt className="order-2 text-meta text-muted-foreground">
                {t("semaines", { count: serie.current_weeks })}
              </dt>
              <dd className="order-1 text-display font-extrabold text-foreground tabular-nums">
                {serie.current_weeks}
              </dd>
            </div>
          )}
          <div className="flex flex-col gap-0.5 pl-3">
            <dt className="order-2 text-meta text-muted-foreground">
              {t("versets", { count: p.month_saved_verses })}
            </dt>
            <dd className="order-1 text-display font-extrabold text-foreground tabular-nums">
              {p.month_saved_verses}
            </dd>
          </div>
        </dl>
        <ol aria-label={t("dernieres")} className="grid grid-cols-12 gap-1">
          {semaines.map((s, i) => (
            <li key={fins[i] ?? i}>
              <span aria-hidden="true" className={`block h-6 rounded-md ${CASE[s]}`} />
              <span className="sr-only">
                {t("semaine", { date: jour(fins[i] ?? ""), etat: t(`etat.${s}`) })}
              </span>
            </li>
          ))}
        </ol>
        <p className="text-meta text-muted-foreground">{t("protegee")}</p>
      </section>

      {etape !== null && (
        <section
          aria-labelledby="parcours-etape"
          className="flex items-center gap-3 rounded-card border border-card-line bg-card p-4"
        >
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"
          >
            <Icon
              name={etape === "department" || etape === "tribe" ? "users" : "check"}
              className="size-5"
            />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-meta text-muted-foreground">{t("prochaine")}</span>
            <h2 id="parcours-etape" className="text-item font-semibold text-foreground">
              {t(`etape.${etape}.titre`)}
            </h2>
            <p className="text-small text-muted-foreground">{t(`etape.${etape}.texte`)}</p>
          </div>
          {lien !== null && (
            <Link
              prefetch={false}
              href={lien}
              className="inline-flex min-h-button shrink-0 items-center rounded-lg bg-primary px-4 text-small font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t("voir")}
            </Link>
          )}
        </section>
      )}

      <p className="flex items-start gap-1.5 text-meta text-muted-foreground">
        <Icon name="lock" className="mt-0.5 size-3.5" />
        {t("prive")}
      </p>
    </>
  );
}
