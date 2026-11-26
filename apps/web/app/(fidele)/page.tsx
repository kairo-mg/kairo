import { dateCivile, getPublicStorageUrl, joursEntre } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { programmesDuFidele } from "../../lib/agenda";
import { getCurrentPerson } from "../../lib/auth";
import { getCurrentCommunity } from "../../lib/community";
import {
  appartenanceDuFideleConnecte,
  egliseDuFidele,
  FUSEAU_DE_REPLI,
  fuseauDuFidele,
  tailleDuBonjour,
} from "../../lib/fidele";
import { getServerSupabase } from "../../lib/supabase/server";
import { BoutonEnregistrer } from "./enregistrer";
import { BoutonPartager } from "./partager";
import { PucePublic } from "./messages/puce-public";
import { PartagerVerset } from "./verset-du-jour";

// L'accueil de l'espace fidèle (planche « accueil ») : sans fiche connectée dans cette communauté, on va à la connexion.
// V06-02 · L'en-tête : le logo de l'église, la date du jour (fuseau de l'église), « Bonjour, prénom » sur UNE ligne ; la
//   taille baisse par paliers pour un prénom long, puis « … ». La cloche (V06-04) mène aux notifications, avec un
//   point quand il y en a de nouvelles ; la lampe (série, V06-21) à sa gauche mène à « Ma série » : le nombre de
//   semaines de suite (rien à 0), dorée quand la personne est pointée cette semaine.
// V06-03 · Le verset du jour (daily_verses, fuseau de l'église) et son bouton « Partager ».
// V06-12 · Quand le culte est en direct, une bannière rouge mène à la page Direct.
// V06-09 · « Annonces » : les messages reçus que l'auteur a choisi d'afficher sur l'accueil, des 30 derniers jours
//   (3 au plus), chacun mène au message complet ; « Tous les messages » mène à la liste.
// V06-15 · « Prochain programme » (module Agenda) : le premier programme qui concerne la personne, le compte à rebours
//   (« Aujourd'hui », « Demain », « Dans 3 jours », en jours civils de l'église), « Ajouter au calendrier » (.ics),
//   « Agenda » et « Partager » (V06-13).
// Les départements sont dans « Mon église » (/eglise) ; la déconnexion et les absences dans « Moi » (/moi).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.accueil");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function HomePage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");

  const [t, tv, te, format, supabase] = await Promise.all([
    getTranslations("fidele.accueil"),
    getTranslations("fidele.accueil.verset"),
    getTranslations("fidele.moi.enregistres"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, community.id) : null;
  const maintenant = new Date();
  // Lot F · Les lectures de l'accueil partent EN MÊME TEMPS (chacune est un aller-retour vers la base) : la page attend
  // la plus lente, plus la somme de toutes.
  const rien = Promise.resolve({ data: null });
  const [
    { data: versets },
    { data: notifications },
    { data: series },
    { data: seances },
    { data: recus },
    { data: agendaActif },
    { data: enregistres },
    { timeZone },
  ] = await Promise.all([
    supabase && eglise ? supabase.rpc("verse_of_the_day", { p_church: eglise }) : rien,
    // V06-04 · Le nombre de notifications non lues, pour la cloche
    supabase ? supabase.rpc("my_notifications", { p_community: community.id }) : rien,
    // V06-21 · La lampe (série) : aucune ligne si le module Série est inactif (la base décide)
    supabase && eglise ? supabase.rpc("my_streak", { p_church: eglise }) : rien,
    // V06-12 · Le direct en cours (module Direct : la base ne renvoie rien sinon)
    supabase && eglise ? supabase.rpc("current_live_session", { p_church: eglise }) : rien,
    // V06-09 · Les annonces de l'accueil (module Annonces : la base ne renvoie rien sinon)
    supabase ? supabase.rpc("my_messages", { p_community: community.id, p_home_only: true }) : rien,
    supabase && eglise ? supabase.rpc("has_module", { p_church: eglise, p_key: "agenda" }) : rien,
    // V06-25 · Ce qui est déjà enregistré (le verset du jour, le prochain programme)
    supabase && eglise ? supabase.rpc("my_saved_items", { p_church: eglise }) : rien,
    // Le fuseau de SON église (my_member_card : rendu même sans verset du jour), pour la date, les heures, les jours
    supabase && eglise
      ? fuseauDuFidele(supabase, eglise)
      : Promise.resolve({ timeZone: FUSEAU_DE_REPLI }),
  ]);
  const verset = versets?.[0] ?? null;
  const nonLues = (notifications ?? []).filter((n) => n.read_at === null).length;
  const serie = series?.[0] ?? null;
  const seance = seances?.[0] ?? null;
  const annonces = (recus ?? []).filter((m) => m.church_id === eglise).slice(0, 3);
  // Ce qui dépend des premières lectures, encore en parallèle : les plateformes du direct, le prochain programme
  // (V06-15, 60 jours au plus)
  const [{ data: plateformesEnDirect }, programmes] = await Promise.all([
    supabase && seance
      ? supabase
          .from("live_platforms")
          .select("name")
          .in("id", seance.platform_ids)
          .order("position")
      : rien,
    supabase && eglise && agendaActif
      ? programmesDuFidele(
          supabase,
          person.id,
          eglise,
          maintenant,
          new Date(maintenant.getTime() + 60 * 86_400_000),
        )
      : Promise.resolve([]),
  ]);
  const prochain = programmes.find((p) => Date.parse(p.endsAt) > maintenant.getTime()) ?? null;
  const dans = prochain
    ? joursEntre(
        dateCivile(maintenant, timeZone),
        dateCivile(new Date(prochain.startsAt), timeZone),
      )
    : 0;
  const versetEnregistre =
    (enregistres ?? []).find((e) => e.kind === "verse" && e.verse_day === verset?.day_of_year)
      ?.id ?? null;
  const programmeEnregistre =
    (enregistres ?? []).find((e) => e.kind === "service" && e.service_id === prochain?.id)?.id ??
    null;
  const libellesEnregistrer = {
    enregistrer: te("enregistrer"),
    enregistre: te("enregistre"),
    erreur: te("erreur"),
  };
  const heureDe = (instant: string) =>
    format.dateTime(new Date(instant), { hour: "numeric", minute: "2-digit", timeZone });
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const bonjour = t("bonjour", { prenom: person.firstName });
  const aujourdhui = format.dateTime(maintenant, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  });

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <header className="flex min-w-0 items-center gap-2.5 pt-4">
          {logo !== null && (
            // Comme la connexion : une balise <img> simple (un logo SVG n'est jamais servi en ligne dans la page)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt={t("logo", { eglise: community.name })}
              width={44}
              height={44}
              className="size-11 shrink-0 rounded-xl bg-brand object-cover"
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-small text-muted-foreground first-letter:uppercase">
              {t("date", { date: aujourdhui })}
            </span>
            <h1
              title={bonjour}
              className={`truncate font-extrabold leading-tight text-foreground ${tailleDuBonjour(bonjour, serie !== null)}`}
            >
              {bonjour}
            </h1>
          </div>
          {serie !== null && (
            <Link
              href="/serie"
              aria-label={t("lampe", { count: serie.current_weeks, allumee: String(serie.lit) })}
              className={`flex h-button shrink-0 items-center gap-1 rounded-full border px-3 text-item font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                serie.lit
                  ? "border-warning bg-warning/20 text-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              <Icon name="lamp" className="size-5" />
              {serie.current_weeks > 0 && <span>{serie.current_weeks}</span>}
            </Link>
          )}
          <Link
            href="/notifications"
            aria-label={t("cloche", { count: nonLues })}
            className="relative flex size-button shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="bell" className="size-5.5" />
            {nonLues > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-2.5 right-2.5 size-2.5 rounded-full border-2 border-card bg-destructive"
              />
            )}
          </Link>
        </header>

        {seance !== null && (
          <Link
            href="/direct"
            className="flex min-h-button items-center gap-3 rounded-card border border-destructive/30 bg-card px-4 py-3.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-destructive px-2.5 py-1 text-meta font-bold text-white uppercase">
              <span aria-hidden="true" className="size-2 rounded-full bg-white" />
              {t("direct.enDirect")}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-item font-semibold text-foreground">{t("direct.titre")}</span>
              <span className="truncate text-small text-muted-foreground">
                {format.list((plateformesEnDirect ?? []).map((p) => p.name))}
              </span>
            </span>
            <Icon
              name="chevron-right"
              aria-hidden="true"
              className="size-5 shrink-0 text-foreground"
            />
          </Link>
        )}

        <section
          aria-labelledby="verset-du-jour"
          className="flex flex-col gap-3.5 rounded-3xl bg-brand-dark px-5.5 pt-5.5 pb-2.5 text-brand-foreground"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="verset-du-jour" className="text-meta font-bold tracking-wider uppercase">
              {tv("titre")}
            </h2>
            {verset && (
              <span className="text-small">{tv("source", { reference: verset.reference })}</span>
            )}
          </div>
          {verset ? (
            <>
              <p className="font-heading text-verse">{verset.text}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-foreground/15 pt-1.5">
                <PartagerVerset texte={verset.text} reference={verset.reference} />
                {eglise !== null && (
                  <BoutonEnregistrer
                    churchId={eglise}
                    cible={{ kind: "verse", verseDay: verset.day_of_year }}
                    enregistreId={versetEnregistre}
                    libelles={libellesEnregistrer}
                    surFonce
                  />
                )}
              </div>
            </>
          ) : (
            <p className="pb-3 text-item">{tv("indisponible")}</p>
          )}
        </section>

        {prochain !== null && (
          <section
            aria-labelledby="prochain-programme"
            className="flex flex-col gap-3 rounded-card border border-border bg-card p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="prochain-programme"
                className="text-meta font-bold tracking-wider text-primary uppercase"
              >
                {t("programme.titre")}
              </h2>
              <span className="rounded-full bg-warning/20 px-2.5 py-0.5 text-meta font-semibold text-foreground">
                {t("programme.dans", { count: dans })}
              </span>
            </div>
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex w-13 shrink-0 flex-col items-center rounded-xl bg-destructive py-1.5 text-white">
                <span className="text-meta font-bold uppercase">
                  {format
                    .dateTime(new Date(prochain.startsAt), { weekday: "short", timeZone })
                    .replace(".", "")}
                </span>
                <span className="text-display leading-none font-extrabold">
                  {format.dateTime(new Date(prochain.startsAt), { day: "numeric", timeZone })}
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-title font-bold break-words text-foreground">
                  {prochain.title}
                </span>
                <span className="text-small text-muted-foreground first-letter:uppercase">
                  {t("programme.quand", {
                    jour: format.dateTime(new Date(prochain.startsAt), {
                      weekday: "long",
                      timeZone,
                    }),
                    debut: heureDe(prochain.startsAt),
                    fin: heureDe(prochain.endsAt),
                  })}
                </span>
                <span className="text-small break-words text-muted-foreground">
                  {[prochain.location.trim(), prochain.groupe ?? t("programme.toutelEglise")]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/api/agenda/${prochain.id}`}
                className="inline-flex min-h-button flex-1 items-center justify-center gap-2 rounded-button border border-primary px-3 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Icon name="calendar-plus" aria-hidden="true" className="size-4.5" />
                {t("programme.ajouter")}
              </a>
              <Link
                href="/agenda"
                className="inline-flex min-h-button items-center rounded-button bg-primary/10 px-4 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {t("programme.agenda")}
              </Link>
              {eglise !== null && (
                <BoutonEnregistrer
                  churchId={eglise}
                  cible={{ kind: "service", serviceId: prochain.id }}
                  enregistreId={programmeEnregistre}
                  libelles={libellesEnregistrer}
                />
              )}
              <BoutonPartager
                texte={t("programme.partageTexte", {
                  titre: prochain.title,
                  quand: format.dateTime(new Date(prochain.startsAt), {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone,
                  }),
                  lieu: prochain.location.trim() || community.name,
                })}
                libelle={t("programme.partager", { titre: prochain.title })}
                className="w-12 bg-primary/10 text-primary"
              />
            </div>
          </section>
        )}

        {annonces.length > 0 && (
          <section aria-labelledby="annonces" className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2
                id="annonces"
                className="border-l-4 border-destructive pl-2.5 text-title font-extrabold text-foreground"
              >
                {t("annonces.titre")}
              </h2>
              <span className="text-small text-muted-foreground">
                {t("annonces.pourVous", { count: annonces.length })}
              </span>
            </div>
            <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-card">
              {annonces.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/messages/${m.id}`}
                    className="flex min-h-button flex-col gap-1.5 px-4 py-3.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <PucePublic type={m.target_type} nom={m.target_name} />
                    <span className="text-item font-semibold text-foreground">{m.title}</span>
                    <span className="text-small text-muted-foreground first-letter:uppercase">
                      {format.dateTime(new Date(m.sent_at), {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        timeZone,
                      })}
                    </span>
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/messages"
                  className="flex min-h-button items-center justify-between px-4 py-3 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {t("annonces.tout")}
                  <Icon name="chevron-right" aria-hidden="true" className="size-4.5" />
                </Link>
              </li>
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
