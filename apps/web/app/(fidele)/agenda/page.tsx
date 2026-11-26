import {
  agendaQuerySchema,
  ajouterJours,
  ajouterMois,
  dateCivile,
  filtrerProgrammes,
  grilleDuMois,
  regrouperProgrammes,
  type AgendaFilter,
  type AgendaQuery,
} from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { cn } from "@kairo/ui/lib/utils";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentPerson } from "../../../lib/auth";
import { fuseauDeLEglise, programmesDuFidele, type ProgrammeAffiche } from "../../../lib/agenda";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte, egliseDuFidele } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";

// V06-14 · L'agenda des fidèles (planche « agenda ») : les sept prochains jours, dépliables en mois ; la liste qui défile
// (« Aujourd'hui », « Cette semaine », puis par mois) ; les filtres Tout, Cultes (les programmes de toute l'église), Ma
// tribu, Mes départements. Tout l'état est dans l'adresse (?filtre, ?vue, ?jour, ?mois) : la page se rend au serveur,
// fonctionne sans JavaScript et le bouton « retour » du téléphone revient au choix précédent.
// Chaque programme a son « Ajouter au calendrier » (.ics, V06-15). « Synchroniser » (abonnement, V06-16) viendra avec
// sa tâche (ligne de coupe de la fiche).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.agenda");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const FILTRES: { cle: AgendaFilter; libelle: "tout" | "cultes" | "tribu" | "departements" }[] = [
  { cle: "tout", libelle: "tout" },
  { cle: "cultes", libelle: "cultes" },
  { cle: "tribu", libelle: "tribu" },
  { cle: "departements", libelle: "departements" },
];

function adresse(q: AgendaQuery, changement: Partial<AgendaQuery>): string {
  const suite = { ...q, ...changement };
  const params = new URLSearchParams();
  if (suite.filtre !== "tout") params.set("filtre", suite.filtre);
  if (suite.vue !== "semaine") params.set("vue", suite.vue);
  if (suite.mois && suite.vue === "mois") params.set("mois", suite.mois);
  if (suite.jour) params.set("jour", suite.jour);
  const texte = params.toString();
  return texte ? `/agenda?${texte}` : "/agenda";
}

// Une date civile, lue à midi UTC : jamais de glissement d'un jour
const midi = (jour: string) => new Date(`${jour}T12:00:00Z`);

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [brut, t, format, supabase] = await Promise.all([
    searchParams,
    getTranslations("fidele.agenda"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, community.id) : null;
  if (supabase === null || eglise === null) notFound();
  const q = agendaQuerySchema.parse({
    filtre: brut.filtre,
    vue: brut.vue,
    jour: brut.jour,
    mois: brut.mois,
  });
  const [{ data: actif }, timeZone] = await Promise.all([
    supabase.rpc("has_module", { p_church: eglise, p_key: "agenda" }),
    fuseauDeLEglise(supabase, eglise),
  ]);

  const maintenant = new Date();
  const aujourdhui = dateCivile(maintenant, timeZone);
  const moisCourant = aujourdhui.slice(0, 7);
  const dernierMois = ajouterMois(moisCourant, 2);
  // Les trois mois affichés : du début d'aujourd'hui (une marge d'un jour, le fuseau fait le reste) à la fin du 3e mois
  const programmes = actif
    ? await programmesDuFidele(
        supabase,
        person.id,
        eglise,
        new Date(maintenant.getTime() - 86_400_000),
        new Date(`${ajouterMois(moisCourant, 3)}-02T00:00:00Z`),
      )
    : [];
  const filtres = filtrerProgrammes(programmes, q.filtre);
  const jourDe = (p: ProgrammeAffiche) => dateCivile(new Date(p.startsAt), timeZone);
  const jours = new Set(filtres.map(jourDe));
  const mois = q.mois && q.mois >= moisCourant && q.mois <= dernierMois ? q.mois : moisCourant;
  const semaine = Array.from({ length: 7 }, (_, i) => ajouterJours(aujourdhui, i));

  const nomDuMois = (m: string) =>
    format.dateTime(midi(`${m}-01`), { month: "long", year: "numeric", timeZone: "UTC" });
  const jourCourt = (jour: string) =>
    format.dateTime(midi(jour), { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const jourLong = (jour: string) =>
    format.dateTime(midi(jour), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const heure = (instant: string) =>
    format.dateTime(new Date(instant), { hour: "numeric", minute: "2-digit", timeZone });

  const ligne = (p: ProgrammeAffiche, avecDate: boolean) => {
    const jour = jourDe(p);
    return (
      <li key={p.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
        {avecDate ? (
          <span className="flex w-10 shrink-0 flex-col items-center text-foreground">
            <span className="text-meta font-semibold uppercase">{jourCourt(jour)}</span>
            <span className="text-title font-extrabold">{Number(jour.slice(8))}</span>
          </span>
        ) : (
          <span aria-hidden="true" className="h-10 w-1 shrink-0 rounded-full bg-primary" />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-item font-semibold break-words text-foreground">{p.title}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-small text-muted-foreground">
            {p.audience === "church"
              ? t("heureEglise", { heure: heure(p.startsAt) })
              : heure(p.startsAt)}
            {p.groupe && (
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-meta font-semibold text-foreground",
                  p.audience === "tribe" ? "bg-warning/20" : "bg-primary/10",
                )}
              >
                {p.groupe}
              </span>
            )}
          </span>
        </span>
        <a
          href={`/api/agenda/${p.id}`}
          aria-label={t("ajouterNom", { titre: p.title, jour: jourLong(jour) })}
          className="flex size-button shrink-0 items-center justify-center rounded-button text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Icon name="calendar-plus" className="size-5" />
        </a>
      </li>
    );
  };
  const carte = (liste: ProgrammeAffiche[], avecDate: boolean) => (
    <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-card">
      {liste.map((p) => ligne(p, avecDate))}
    </ul>
  );
  const vide = (texte: string) => (
    <p className="rounded-card border border-border bg-card px-4 py-5 text-center text-small text-muted-foreground">
      {texte}
    </p>
  );
  const etiquette = "text-meta font-bold tracking-wider text-muted-foreground uppercase";

  let liste: ReactNode;
  if (q.jour) {
    const duJour = filtres.filter((p) => jourDe(p) === q.jour);
    liste = (
      <section aria-labelledby="jour-choisi" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 id="jour-choisi" className={etiquette}>
            {jourLong(q.jour)}
          </h2>
          <Link
            href={adresse(q, { jour: undefined })}
            className="inline-flex min-h-button items-center text-small font-semibold text-primary"
          >
            {t("toutAfficher")}
          </Link>
        </div>
        {duJour.length ? carte(duJour, false) : vide(t("aucunCeJour"))}
      </section>
    );
  } else {
    const aRegrouper =
      q.vue === "mois" ? filtres.filter((p) => jourDe(p).startsWith(mois)) : filtres;
    const groupes = regrouperProgrammes(aRegrouper, aujourdhui, timeZone);
    liste = groupes.length
      ? groupes.map((g) => {
          const titre =
            g.type === "aujourdhui"
              ? t("aujourdhui")
              : g.type === "semaine"
                ? t("cetteSemaine")
                : nomDuMois(g.mois);
          const id = `groupe-${g.type === "mois" ? g.mois : g.type}`;
          return (
            <section key={id} aria-labelledby={id} className="flex flex-col gap-2">
              <h2 id={id} className={etiquette}>
                {titre}
              </h2>
              {carte(g.programmes, g.type !== "aujourdhui")}
            </section>
          );
        })
      : vide(actif ? t("aucunFiltre") : t("inactif"));
  }

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-safe pb-tabbar">
        <header className="flex flex-col pt-4">
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
          <span className="text-small text-muted-foreground first-letter:uppercase">
            {t("periode", {
              de: format.dateTime(midi(`${moisCourant}-01`), { month: "long", timeZone: "UTC" }),
              a: nomDuMois(dernierMois),
            })}
          </span>
        </header>

        {q.vue === "semaine" ? (
          <>
            <nav aria-label={t("septJours")} className="grid grid-cols-7 gap-1">
              {semaine.map((jour) => {
                const choisi = q.jour === jour;
                return (
                  <Link
                    key={jour}
                    href={adresse(q, { jour: choisi ? undefined : jour })}
                    aria-current={choisi ? "date" : undefined}
                    aria-label={`${jourLong(jour)}${jours.has(jour) ? t("programmePrevu") : ""}`}
                    className={cn(
                      "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border py-1.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      choisi
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground",
                    )}
                  >
                    <span className="text-meta font-semibold uppercase">{jourCourt(jour)}</span>
                    <span className="text-title font-extrabold">{Number(jour.slice(8))}</span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 rounded-full",
                        jours.has(jour) ? (choisi ? "bg-primary-foreground" : "bg-primary") : "",
                      )}
                    />
                  </Link>
                );
              })}
            </nav>
            <Link
              href={adresse(q, { vue: "mois", mois: moisCourant, jour: undefined })}
              className="inline-flex min-h-button items-center gap-1 self-center text-small font-semibold text-primary"
            >
              {t("voirMois")}
              <Icon name="chevron-down" aria-hidden="true" className="size-4" />
            </Link>
          </>
        ) : (
          <section
            aria-label={t("calendrierDe", { mois: nomDuMois(mois) })}
            className="flex flex-col gap-2 rounded-card border border-border bg-card px-3 pt-3.5 pb-2"
          >
            <div className="flex items-center justify-between">
              {mois > moisCourant ? (
                <Link
                  href={adresse(q, { mois: ajouterMois(mois, -1), jour: undefined })}
                  aria-label={t("moisPrecedent")}
                  className="flex size-button items-center justify-center rounded-button text-foreground"
                >
                  <Icon name="chevron-left" className="size-5" />
                </Link>
              ) : (
                <span className="size-button" />
              )}
              <span className="text-title font-extrabold text-foreground first-letter:uppercase">
                {nomDuMois(mois)}
              </span>
              {mois < dernierMois ? (
                <Link
                  href={adresse(q, { mois: ajouterMois(mois, 1), jour: undefined })}
                  aria-label={t("moisSuivant")}
                  className="flex size-button items-center justify-center rounded-button text-foreground"
                >
                  <Icon name="chevron-right" className="size-5" />
                </Link>
              ) : (
                <span className="size-button" />
              )}
            </div>
            <div
              aria-hidden="true"
              className="grid grid-cols-7 text-center text-meta font-semibold text-muted-foreground"
            >
              {["l", "ma", "me", "j", "v", "s", "d"].map((j) => (
                <span key={j} className="uppercase">
                  {j.slice(0, 1)}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {grilleDuMois(mois).map((jour, i) =>
                jour === null ? (
                  <span key={`vide-${i}`} />
                ) : (
                  <Link
                    key={jour}
                    href={adresse(q, { jour: q.jour === jour ? undefined : jour })}
                    aria-current={q.jour === jour ? "date" : undefined}
                    aria-label={`${jourLong(jour)}${jours.has(jour) ? t("programmePrevu") : ""}`}
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center rounded-lg text-copy focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      q.jour === jour
                        ? "bg-primary font-bold text-primary-foreground"
                        : jour === aujourdhui
                          ? "font-bold text-primary"
                          : jour < aujourdhui
                            ? "text-muted-foreground"
                            : "text-foreground",
                    )}
                  >
                    {Number(jour.slice(8))}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1 rounded-full",
                        jours.has(jour)
                          ? q.jour === jour
                            ? "bg-primary-foreground"
                            : "bg-primary"
                          : "",
                      )}
                    />
                  </Link>
                ),
              )}
            </div>
            <Link
              href={adresse(q, { vue: "semaine", mois: undefined, jour: undefined })}
              className="inline-flex min-h-button items-center gap-1 self-center text-small font-semibold text-primary"
            >
              {t("reduire")}
              <Icon name="chevron-up" aria-hidden="true" className="size-4" />
            </Link>
          </section>
        )}

        <nav aria-label={t("filtrer")} className="flex flex-wrap gap-2">
          {FILTRES.map((f) => (
            <Link
              key={f.cle}
              href={adresse(q, { filtre: f.cle })}
              aria-current={q.filtre === f.cle ? "true" : undefined}
              className={cn(
                "inline-flex min-h-button items-center rounded-full border px-4 text-small font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                q.filtre === f.cle
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-foreground",
              )}
            >
              {t(`filtres.${f.libelle}`)}
            </Link>
          ))}
        </nav>

        <div className="flex flex-col gap-4">{liste}</div>
      </main>
    </>
  );
}
