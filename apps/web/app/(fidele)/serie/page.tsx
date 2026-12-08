import { etiquetteSemaine, messageSerie, retourMaximal, type EtatSemaine } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte, egliseDuFidele } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { mettreEnPause, reprendre } from "./actions";

// V06-21 · « Ma série » (planche « serie », décision 17) : la lampe, le nombre de semaines de suite avec au moins une
// présence pointée, le record, les 12 dernières semaines, la pause pour un voyage, « Comment ça marche ».
// Tout est calculé par la base (my_streak), rien n'est stocké. PRIVÉE : seule la personne la voit, aucun classement.
// Reportés avec leur tâche : « Prochain badge » (écrans des badges, 1.5.0) et « Partager ma carte » (V06-24).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.serie");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CASE: Record<EtatSemaine, string> = {
  present: "bg-primary",
  pending: "border-2 border-brand-secondary bg-card",
  excused: "bg-brand-secondary-light",
  none: "bg-muted",
  absent: "bg-muted",
};

export default async function SeriePage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.serie"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, community.id) : null;
  if (supabase === null || eglise === null) notFound();
  // Aucune ligne : module Série inactif, ou la personne n'est pas membre (la base décide, règle 11)
  const { data } = await supabase.rpc("my_streak", { p_church: eglise });
  const serie = data?.[0];
  if (serie === undefined) notFound();

  const jour = (date: string, mois: "long" | "short" = "long") =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      day: "numeric",
      month: mois,
      timeZone: "UTC",
    });
  const message = messageSerie({
    actuelle: serie.current_weeks,
    allumee: serie.lit,
    deRetour: serie.welcome_back,
  });
  const semaines = (serie.last_weeks ?? []) as EtatSemaine[];
  const fins = serie.last_week_ends ?? [];
  const presentes = semaines.filter((s) => s === "present").length;
  const messages = (cle: "pause" | "reprise") => ({
    succes: t(`${cle}.fait`),
    formulaire: t(`${cle}.erreurFormulaire`),
    refus: t(`${cle}.erreur`),
    deja: t(`${cle}.deja`),
    lie: t(`${cle}.erreur`),
    technique: t(`${cle}.erreur`),
    enCours: t(`${cle}.enCours`),
  });
  const comment = [
    serie.scope === "sunday" ? t("comment.dimanche") : t("comment.tous"),
    ...(serie.other_churches ? [t("comment.autresEglises", { communaute: community.name })] : []),
    ...(serie.excused_keeps ? [t("comment.protegee")] : []),
    t("comment.direct"),
  ];

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-safe pb-tabbar">
        <header className="flex items-center gap-2 pt-3.5">
          <Link
            href="/"
            aria-label={t("retour")}
            className="flex size-button shrink-0 items-center justify-center rounded-full bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="chevron-left" className="size-5.5" />
          </Link>
          <h1 className="text-page font-extrabold text-foreground">{t("titre")}</h1>
        </header>

        <section
          aria-label={t("actuelle")}
          className="relative isolate flex flex-col items-center gap-1 overflow-hidden rounded-3xl bg-linear-160 from-brand-night to-brand-dark px-5 pt-6.5 pb-4.5 text-center text-brand-foreground"
        >
          {/* Lot V1b · la lueur dorée autour de la lampe (planche .serie-hero), sous le contenu */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-1/3 -z-10 h-full bg-radial from-brand-secondary/20 to-transparent to-60%"
          />
          <Icon
            name="lamp"
            strokeWidth={1.4}
            className={`size-16 ${serie.lit ? "text-brand-secondary" : "text-brand-foreground/60"}`}
          />
          <p className="text-6xl font-extrabold tabular-nums">{serie.current_weeks}</p>
          <p className="text-item font-semibold text-on-dark">
            {t("semaines", { count: serie.current_weeks })}
          </p>
          <p className="mt-2 mb-1.5 max-w-xs text-copy">
            {t(`message.${message}`, { suivante: serie.current_weeks + 1 })}
          </p>
          {!serie.lit && (
            <Link
              href="/presence"
              className="mt-1 inline-flex min-h-button items-center gap-1.5 rounded-button bg-brand-secondary px-4.5 text-copy font-bold text-brand-night focus-visible:ring-2 focus-visible:ring-brand-foreground focus-visible:outline-none"
            >
              <Icon name="qr" className="size-4.5" />
              {t("pointer")}
            </Link>
          )}
          {serie.record_weeks > 0 && serie.record_from && serie.record_to && (
            <p className="mt-2.5 flex w-full items-center justify-center gap-1.5 border-t border-brand-foreground/15 pt-3 text-small text-on-dark">
              <Icon name="award" className="size-4" />
              {t("record", {
                count: serie.record_weeks,
                du: jour(serie.record_from),
                au: jour(serie.record_to),
              })}
            </p>
          )}
        </section>

        <section
          aria-labelledby="serie-semaines"
          className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="serie-semaines" className="text-title font-bold text-foreground">
              {t("dernieres")}
            </h2>
            <span className="text-meta text-muted-foreground">
              {t("surDouze", { n: presentes, total: semaines.length })}
            </span>
          </div>
          <ol className="grid grid-cols-12 gap-1.25">
            {semaines.map((s, i) => (
              <li key={fins[i] ?? i} className="flex flex-col items-center gap-1">
                <span aria-hidden="true" className={`h-5.5 w-full rounded-md ${CASE[s]}`} />
                <span className="sr-only">
                  {t("semaine", { date: jour(fins[i] ?? "", "long"), etat: t(`etat.${s}`) })}
                </span>
              </li>
            ))}
          </ol>
          <div
            aria-hidden="true"
            className="grid grid-cols-12 gap-1 text-meta text-muted-foreground"
          >
            {semaines.map((_, i) => (
              // La dernière date s'aligne à droite (elle déborde vers la gauche, jamais hors de la carte)
              <span
                key={fins[i] ?? i}
                className={`flex whitespace-nowrap ${i === semaines.length - 1 ? "justify-end" : ""}`}
              >
                {etiquetteSemaine(i, semaines.length) && fins[i] ? jour(fins[i], "short") : ""}
              </span>
            ))}
          </div>
          {serie.excused_keeps && (
            <p className="flex items-center gap-2 text-meta text-muted-foreground">
              <span aria-hidden="true" className="size-3 rounded-sm bg-brand-secondary-light" />
              {t("legendeProtegee")}
            </p>
          )}
        </section>

        {serie.excused_keeps && (
          <section
            aria-labelledby="serie-pause"
            className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10.5 shrink-0 items-center justify-center rounded-xl bg-brand-secondary-light text-brand-secondary-dark"
              >
                <Icon name="calendar" className="size-5" />
              </span>
              <div className="flex min-w-0 flex-col">
                <h2 id="serie-pause" className="text-item font-semibold text-foreground">
                  {serie.pause_until ? t("pause.enCoursTitre") : t("pause.titre")}
                </h2>
                <p className="text-small text-muted-foreground">
                  {serie.pause_until
                    ? t("pause.jusquau", { date: jour(serie.pause_until) })
                    : t("pause.texte", { count: serie.max_pause_weeks })}
                </p>
              </div>
            </div>
            {serie.pause_until ? (
              <FormulaireAdmin
                action={reprendre}
                bouton={t("reprise.bouton")}
                variant="outline"
                messages={messages("reprise")}
              >
                <input type="hidden" name="churchId" value={eglise} />
              </FormulaireAdmin>
            ) : (
              <FormulaireAdmin
                action={mettreEnPause}
                bouton={t("pause.bouton")}
                variant="outline"
                messages={messages("pause")}
              >
                <input type="hidden" name="churchId" value={eglise} />
                <label className="flex flex-col gap-1.5 text-small font-semibold text-foreground">
                  {t("pause.retour")}
                  <input
                    type="date"
                    name="jusquau"
                    required
                    min={serie.today}
                    max={retourMaximal(serie.today, serie.max_pause_weeks)}
                    className="h-button rounded-lg border border-input bg-card px-3 text-copy font-normal"
                  />
                </label>
              </FormulaireAdmin>
            )}
          </section>
        )}

        <section aria-labelledby="serie-comment" className="flex flex-col gap-2.5">
          <h2 id="serie-comment" className="text-title font-bold text-foreground">
            {t("comment.titre")}
          </h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-copy text-foreground">
            {comment.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="flex items-start gap-1.5 text-meta text-muted-foreground">
            <Icon name="lock" className="mt-0.5 size-3.5" />
            {t("privee")}
          </p>
        </section>
      </main>
    </>
  );
}
