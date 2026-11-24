import { getPublicStorageUrl } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../lib/auth";
import { getCurrentCommunity } from "../lib/community";
import { egliseDuFidele, tailleDuBonjour } from "../lib/fidele";
import { getServerSupabase } from "../lib/supabase/server";
import { BarreFidele } from "./barre-fidele";
import { PucePublic } from "./messages/puce-public";
import { PartagerVerset } from "./verset-du-jour";

// L'accueil de l'espace fidèle (planche « accueil ») : sans fiche connectée dans cette communauté, on va à la connexion.
// V06-02 · L'en-tête : le logo de l'église, la date du jour (fuseau de l'église), « Bonjour, prénom » sur UNE ligne ; la
//   taille baisse par paliers pour un prénom long, puis « … ». La cloche (V06-04) mène aux notifications, avec un
//   point quand il y en a de nouvelles ; la lampe (série, V06-21) s'ajoutera à sa gauche.
// V06-03 · Le verset du jour (daily_verses, fuseau de l'église) et son bouton « Partager ».
// V06-12 · Quand le culte est en direct, une bannière rouge mène à la page Direct.
// V06-09 · « Annonces » : les messages reçus que l'auteur a choisi d'afficher sur l'accueil, des 30 derniers jours
//   (3 au plus), chacun mène au message complet ; « Tous les messages » mène à la liste.
// Le prochain programme (V06-15) arrive avec l'agenda.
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
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");

  const [t, tv, format, supabase] = await Promise.all([
    getTranslations("fidele.accueil"),
    getTranslations("fidele.accueil.verset"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, person.id) : null;
  const { data: versets } =
    supabase && eglise
      ? await supabase.rpc("verse_of_the_day", { p_church: eglise })
      : { data: null };
  const verset = versets?.[0] ?? null;
  // V06-04 · Le nombre de notifications non lues, pour la cloche
  const { data: notifications } = supabase
    ? await supabase.rpc("my_notifications", { p_community: community.id })
    : { data: [] };
  const nonLues = (notifications ?? []).filter((n) => n.read_at === null).length;
  // V06-12 · Le direct en cours (module Direct : la base ne renvoie rien sinon) et ses plateformes
  const { data: seances } =
    supabase && eglise
      ? await supabase.rpc("current_live_session", { p_church: eglise })
      : { data: null };
  const seance = seances?.[0] ?? null;
  const { data: plateformesEnDirect } =
    supabase && seance
      ? await supabase
          .from("live_platforms")
          .select("name")
          .in("id", seance.platform_ids)
          .order("position")
      : { data: null };
  // V06-09 · Les annonces de l'accueil (module Annonces : la base ne renvoie rien sinon)
  const { data: recus } = supabase
    ? await supabase.rpc("my_messages", { p_community: community.id, p_home_only: true })
    : { data: null };
  const annonces = (recus ?? []).filter((m) => m.church_id === eglise).slice(0, 3);
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const bonjour = t("bonjour", { prenom: person.firstName });
  const aujourdhui = format.dateTime(new Date(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: verset?.timezone ?? undefined,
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
              className={`truncate font-extrabold leading-tight text-foreground ${tailleDuBonjour(bonjour)}`}
            >
              {bonjour}
            </h1>
          </div>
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
              <PartagerVerset texte={verset.text} reference={verset.reference} />
            </>
          ) : (
            <p className="pb-3 text-item">{tv("indisponible")}</p>
          )}
        </section>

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
                        timeZone: verset?.timezone ?? undefined,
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
      <BarreFidele />
    </>
  );
}
