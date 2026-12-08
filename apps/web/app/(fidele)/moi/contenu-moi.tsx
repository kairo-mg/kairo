import { getPublicStorageUrl, initiales, type Community } from "@kairo/core";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";
import { FUSEAU_DE_REPLI, moiDuFidele } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { changerCourriels } from "./actions";
import { OngletEnregistres } from "./onglet-enregistres";
import { OngletFiche } from "./onglet-fiche";
import { OngletParcours } from "./onglet-parcours";

export const ONGLETS = ["parcours", "enregistres", "fiche"] as const;
export type Onglet = (typeof ONGLETS)[number];

// Lot P3 · Le CONTENU de « Moi », rendu sous <Suspense> par page.tsx (squelette d'abord). RÈGLE : ce fichier ne fait
// JAMAIS redirect() ni notFound() : le code HTTP est déjà parti avec la coque ; les vérifications sont dans page.tsx.
// V06-01 · « Moi » (onglet de la barre du bas) : signaler une absence (V05-15, déplacé de l'accueil), les courriels
// d'annonces (V06-08 : consentement par église, LCAP) et se déconnecter.
// V06-20 · La carte de membre (planche « fiche ») : initiales (la photo arrive avec V06-23), nom, statut, tribu, date
//   d'arrivée (mois et année), l'église et son logo. Lue par my_member_card : la sienne seulement.
// Lot 26 · Trois onglets (planche « fiche ») : Parcours (V06-22), Enregistrés et Fiche (V06-25). L'onglet est dans
//   l'adresse (?onglet=), rendu par le serveur : il marche sans JavaScript et « retour » revient au précédent.
export async function ContenuMoi({
  community,
  person,
  onglet,
}: {
  community: Community;
  person: { firstName: string; lastName: string };
  onglet: Onglet;
}) {
  const [t, tc, tn, format, supabase] = await Promise.all([
    getTranslations("fidele.moi"),
    getTranslations("fidele.moi.courriels"),
    getTranslations("fidele.navigation"),
    getFormatter(),
    getServerSupabase(),
  ]);
  // Lot P2 (suite) · P2-06 · Tout « Moi » en UN appel (fidele_moi) : l'église, la carte (my_member_card), les courriels
  // d'annonces (my_email_preferences) et les églises où signaler une absence (my_absence_churches, module Suivi
  // pastoral actif). Avant : trois lectures, répétées à chaque préchargement de l'onglet.
  const ecran = supabase ? await moiDuFidele(supabase, community.id) : null;
  const eglise = ecran?.church_id ?? null;
  const carte = ecran?.member_card ?? null;
  const preferences = ecran?.email_preferences ?? [];
  const absenceChurches = ecran?.absence_churches ?? [];
  // Le fuseau de l'église pour les dates des onglets : celui de la carte (my_member_card), sans lecture de plus
  const fuseau = carte?.timezone ?? FUSEAU_DE_REPLI;
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const messages = {
    succes: tc("fait"),
    formulaire: tc("erreur"),
    refus: tc("erreur"),
    deja: tc("erreur"),
    lie: tc("erreur"),
    technique: tc("erreur"),
    enCours: tc("enCours"),
  };

  return (
    <>
      {carte !== null ? (
        <section
          aria-label={t("carte.titre")}
          className="relative isolate flex flex-col gap-1.5 overflow-hidden rounded-3xl bg-linear-150 from-brand-night via-brand-dark via-55% to-brand px-5 pt-5 pb-4 text-brand-foreground shadow-xl"
        >
          {/* Lot V1b · la lueur dorée du coin supérieur droit (planche .moi-card), sous le contenu */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1/2 -right-1/2 -z-10 size-full bg-radial from-brand-secondary/30 to-transparent to-70%"
          />
          <div className="flex items-start justify-between gap-3">
            <span
              aria-hidden="true"
              className="flex size-14.5 items-center justify-center rounded-full bg-brand-foreground text-xl font-extrabold text-brand-dark"
            >
              {initiales(carte.first_name, carte.last_name)}
            </span>
            {logo !== null && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt={t("carte.logo", { eglise: carte.church_name })}
                width={36}
                height={36}
                className="size-9 rounded-lg bg-brand object-cover"
              />
            )}
          </div>
          <p className="mt-1.5 text-verse leading-tight font-extrabold">
            {carte.first_name} {carte.last_name}
          </p>
          <p className="text-copy text-on-dark">
            {[
              t(`carte.statut.${carte.status}`),
              carte.tribe_name,
              t("carte.depuis", {
                date: format.dateTime(new Date(carte.joined_at), {
                  month: "long",
                  year: "numeric",
                  timeZone: carte.timezone,
                }),
              }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {/* Lot V1 · L'église et, à droite, « Ma fiche » (planche) : l'onglet Fiche */}
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-brand-foreground/15 pt-1 text-small font-medium text-on-dark">
            <span className="min-w-0 truncate">{carte.church_name}</span>
            <Link
              prefetch={false}
              href="/moi?onglet=fiche"
              className="flex min-h-button shrink-0 items-center gap-1 rounded-button focus-visible:ring-2 focus-visible:ring-brand-foreground focus-visible:outline-none"
            >
              {t("carte.maFiche")}
              <Icon name="chevron-right" aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </section>
      ) : (
        <p className="text-item font-semibold text-foreground">
          {person.firstName} {person.lastName}
        </p>
      )}
      {eglise !== null && (
        <>
          <nav
            aria-label={t("onglets.titre")}
            className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1"
          >
            {ONGLETS.map((o) => (
              <Link
                prefetch={false}
                key={o}
                href={o === "parcours" ? "/moi" : `/moi?onglet=${o}`}
                aria-current={onglet === o ? "page" : undefined}
                className={`flex min-h-button items-center justify-center rounded-lg text-copy focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                  onglet === o
                    ? "bg-card font-semibold text-foreground shadow-sm"
                    : "font-medium text-muted-foreground"
                }`}
              >
                {t(`onglets.${o}`)}
              </Link>
            ))}
          </nav>
          {/* Lot P3 · Le contenu de l'onglet a son propre squelette : changer d'onglet garde la carte à l'écran */}
          <Suspense key={onglet} fallback={<SqueletteOnglet libelle={tn("chargement")} />}>
            {onglet === "parcours" && <OngletParcours eglise={eglise} />}
            {onglet === "enregistres" && <OngletEnregistres eglise={eglise} fuseau={fuseau} />}
            {onglet === "fiche" && <OngletFiche eglise={eglise} fuseau={fuseau} />}
          </Suspense>
        </>
      )}
      {absenceChurches.length > 0 && (
        <Link
          prefetch={false}
          href="/absences"
          className="flex min-h-button items-center rounded-card border border-card-line bg-card p-4 font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("absences")}
        </Link>
      )}
      {preferences.length > 0 && (
        <section
          aria-labelledby="moi-courriels"
          className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
        >
          <h2 id="moi-courriels" className="text-title font-bold text-foreground">
            {tc("titre")}
          </h2>
          <p className="text-small text-muted-foreground">{tc("texte")}</p>
          {preferences.map((p) => (
            <div key={p.church_id} className="flex flex-col gap-2 border-t border-border pt-3">
              <p className="text-item font-semibold text-foreground">
                {tc("choix", { eglise: p.church_name })}
              </p>
              <p className="text-small text-muted-foreground">
                {p.email_announcements ? tc("abonne") : tc("nonAbonne")}
              </p>
              {p.has_email ? (
                <FormulaireAdmin
                  action={changerCourriels}
                  bouton={p.email_announcements ? tc("seDesabonner") : tc("sAbonner")}
                  variant={p.email_announcements ? "outline" : "default"}
                  reinitialiser={false}
                  messages={messages}
                >
                  <input type="hidden" name="churchId" value={p.church_id} />
                  <input
                    type="hidden"
                    name="consent"
                    value={p.email_announcements ? "non" : "oui"}
                  />
                </FormulaireAdmin>
              ) : (
                <p className="text-small text-muted-foreground">{tc("sansCourriel")}</p>
              )}
            </div>
          ))}
        </section>
      )}
      <form action="/auth/deconnexion" method="post">
        <Button type="submit" variant="outline" className="w-full">
          {t("deconnexion")}
        </Button>
      </form>
    </>
  );
}

// La forme d'un onglet (une carte et quelques lignes)
function SqueletteOnglet({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex flex-col gap-3">
      <Squelette className="h-24" />
      <Squelette className="h-40" />
    </ZoneEnChargement>
  );
}
