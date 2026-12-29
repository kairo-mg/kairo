import {
  accueilFideleSchema,
  dateCivile,
  getPublicStorageUrl,
  joursEntre,
  type AccueilFidele,
  type Community,
} from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { Icon } from "@kairo/ui/components/icon";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { FUSEAU_DE_REPLI, tailleDuBonjour } from "../../lib/fidele";
import { journaliser, journaliserErreur, journaliserException } from "../../lib/journal";
import { ActualiserALEcheance } from "./actualiser";
import { BoutonEnregistrer } from "./enregistrer";
import { BoutonPartager } from "./partager";
import { PucePublic } from "./messages/puce-public";
import { PartagerVerset } from "./verset-du-jour";

// Lot P3 · Le CONTENU de l'accueil, rendu sous <Suspense> par page.tsx : le squelette s'affiche d'abord, puis ce bloc
// quand fidele_home a répondu. RÈGLE : ce fichier ne fait JAMAIS redirect() ni notFound() (le code HTTP est déjà parti
// avec la coque) ; les vérifications sont dans page.tsx. tests/suspense-sans-redirection.test.ts le vérifie.
// L'accueil de l'espace fidèle (planche « accueil ») ; sans fiche connectée, page.tsx renvoie à la connexion.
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
export type LectureAccueil =
  { etat: "ok"; accueil: AccueilFidele } | { etat: "absent" } | { etat: "erreur" };

export async function ContenuAccueil({
  community,
  lecture,
  prenomFiche,
}: {
  community: Community;
  lecture: Promise<LectureAccueil>;
  prenomFiche: string;
}) {
  const [t, tv, te, format, lu] = await Promise.all([
    getTranslations("fidele.accueil"),
    getTranslations("fidele.accueil.verset"),
    getTranslations("fidele.moi.enregistres"),
    getFormatter(),
    lecture,
  ]);
  // Une panne, une forme inattendue ou une réponse vide : l'accueil s'affiche quand même, blocs de l'église vides
  // (journalisé par lireAccueil). Le prénom vient alors de la fiche, lue par page.tsx.
  const a: AccueilFidele | null = lu.etat === "ok" ? lu.accueil : null;
  const prenom = a?.first_name ?? prenomFiche;

  const maintenant = new Date();
  const eglise = a?.church?.id ?? null;
  const timeZone = a?.church?.timezone ?? FUSEAU_DE_REPLI;
  const verset = a?.verse ?? null;
  const nonLues = a?.unread ?? 0;
  const serie = a?.streak ?? null;
  const seance = a?.live ?? null;
  const plateformesEnDirect = (seance?.platforms ?? []).map((name) => ({ name }));
  const annonces = a?.announcements ?? [];
  const prochain = a?.next_service
    ? {
        id: a.next_service.id,
        title: a.next_service.title,
        startsAt: a.next_service.starts_at,
        endsAt: a.next_service.ends_at,
        location: a.next_service.location,
        groupe: a.next_service.group_name,
      }
    : null;
  const dans = prochain
    ? joursEntre(
        dateCivile(maintenant, timeZone),
        dateCivile(new Date(prochain.startsAt), timeZone),
      )
    : 0;
  const versetEnregistre = a?.saved_verse_id ?? null;
  const libellesEnregistrer = {
    enregistrer: te("enregistrer"),
    enregistre: te("enregistre"),
    erreur: te("erreur"),
  };
  const heureDe = (instant: string) =>
    format.dateTime(new Date(instant), { hour: "numeric", minute: "2-digit", timeZone });
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const bonjour = t("bonjour", { prenom });
  const aujourdhui = format.dateTime(maintenant, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  });

  return (
    <>
      {/* Le prochain programme disparaît à son heure de fin, même si l'application reste ouverte */}
      <ActualiserALEcheance instant={prochain?.endsAt ?? null} />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-safe pb-tabbar">
        <header className="flex min-w-0 items-center gap-2.5 pt-3">
          {logo !== null && (
            // Comme la connexion : une balise <img> simple (un logo SVG n'est jamais servi en ligne dans la page)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt={t("logo", { eglise: community.name })}
              width={44}
              height={44}
              className="size-9 shrink-0 rounded-lg bg-brand object-cover"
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
              prefetch={false}
              href="/serie"
              aria-label={t("lampe", { count: serie.current_weeks, allumee: String(serie.lit) })}
              className={`flex h-button shrink-0 items-center gap-1 rounded-full border px-3 text-item font-bold tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                serie.lit
                  ? "border-brand-secondary/50 bg-brand-secondary-light text-brand-secondary-dark"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              <Icon name="lamp" className="size-5" />
              {serie.current_weeks > 0 && <span>{serie.current_weeks}</span>}
            </Link>
          )}
          <Link
            prefetch={false}
            href="/notifications"
            aria-label={t("cloche", { count: nonLues })}
            data-visite="fidele-cloche"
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
        {/* Lot V1c · Plus de bandeau « Confirmez votre adresse » ici : après le scan et la fiche, rien d'autre n'est
            demandé (décision 34). La confirmation, facultative, est dans Moi > Réglages. */}

        {seance !== null && (
          <Link
            prefetch={false}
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
          className="flex flex-col gap-3.5 rounded-3xl bg-brand-night px-5.5 pt-5.5 pb-2.5 text-brand-foreground"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="verset-du-jour"
              className="text-meta font-bold tracking-widest text-brand-secondary uppercase"
            >
              {tv("titre")}
            </h2>
            {verset && (
              <span className="text-small text-on-dark">
                {tv("source", { reference: verset.reference })}
              </span>
            )}
          </div>
          {verset ? (
            <>
              <p className="font-serif text-verse">{verset.text}</p>
              <div className="flex flex-wrap items-center gap-1 border-t border-brand-foreground/15 pt-1.5">
                <PartagerVerset texte={verset.text} reference={verset.reference} />
                {eglise !== null && (
                  <BoutonEnregistrer
                    churchId={eglise}
                    cible={{ kind: "verse", verseDay: verset.day_of_year }}
                    enregistreId={versetEnregistre}
                    libelles={libellesEnregistrer}
                    surFonce
                    iconeSeule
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
            className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
          >
            {/* Lot V1c · Comme la planche : l'étiquette et le délai sur UNE ligne, jamais coupés (whitespace-nowrap) ; la
                pastille de la planche (« chip pill » : 3 px × 8 px, 12 px, demi-gras). Pas de signet ici : la planche
                n'en a pas, et il poussait le délai à la ligne sur un téléphone étroit. */}
            <div className="flex items-center justify-between gap-2">
              <h2
                id="prochain-programme"
                className="min-w-0 truncate text-meta font-bold tracking-widest whitespace-nowrap text-brand-secondary-dark uppercase"
              >
                {t("programme.titre")}
              </h2>
              <span className="shrink-0 rounded-full bg-brand-secondary-light px-2 py-0.75 text-meta font-semibold whitespace-nowrap text-brand-secondary-dark">
                {t("programme.dans", { count: dans })}
              </span>
            </div>
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-14.5 w-13 shrink-0 flex-col items-center justify-center rounded-2xl bg-destructive text-white">
                <span className="text-meta font-bold uppercase">
                  {format
                    .dateTime(new Date(prochain.startsAt), { weekday: "short", timeZone })
                    .replace(".", "")}
                </span>
                <span className="text-greeting leading-tight font-extrabold">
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
                data-touche="contour"
                className="inline-flex min-h-button basis-full items-center justify-center gap-2 rounded-button border border-primary px-3 text-small font-semibold whitespace-nowrap text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {/* Sur sa propre ligne : à 360 px, le libellé ne tenait pas à côté d'« Agenda » et de « Partager » et
                    passait sur deux lignes */}
                <Icon name="calendar-plus" className="size-4" />
                {t("programme.ajouter")}
              </a>
              <Link
                prefetch={false}
                href="/agenda"
                data-touche="tonal"
                className="inline-flex min-h-button flex-1 items-center justify-center rounded-button bg-primary/10 px-4 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {t("programme.agenda")}
              </Link>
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
                touche="tonal"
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
            <ul className="flex flex-col divide-y divide-border rounded-card border border-card-line bg-card">
              {annonces.map((m) => (
                <li key={m.id}>
                  <Link
                    prefetch={false}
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
                  prefetch={false}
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

// fidele_home : « ok » (l'accueil lu et validé), « absent » (aucune fiche ou session inactive : la base rend null) ou
// « erreur » (panne, refus, forme inattendue : journalisé, sans aucune donnée de la personne).
export async function lireAccueil(
  supabase: SessionClient,
  communityId: string,
): Promise<LectureAccueil> {
  try {
    const { data, error } = await supabase.rpc("fidele_home", { p_community: communityId });
    if (error !== null) {
      journaliserErreur("accueil.lecture_refusee", error, "fidele_home");
      return { etat: "erreur" };
    }
    if (data === null) return { etat: "absent" };
    const lu = accueilFideleSchema.safeParse(data);
    if (!lu.success) {
      journaliser("accueil.forme_inattendue", "zod");
      return { etat: "erreur" };
    }
    return { etat: "ok", accueil: lu.data };
  } catch (erreur) {
    journaliserException("accueil.lecture_refusee", erreur, "fidele_home");
    return { etat: "erreur" };
  }
}
