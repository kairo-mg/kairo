import { getPublicStorageUrl, initiales } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte, egliseDuFidele, FUSEAU_DE_REPLI } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { changerCourriels } from "./actions";
import { OngletEnregistres } from "./onglet-enregistres";
import { OngletFiche } from "./onglet-fiche";
import { OngletParcours } from "./onglet-parcours";

const ONGLETS = ["parcours", "enregistres", "fiche"] as const;
type Onglet = (typeof ONGLETS)[number];

// V06-01 · « Moi » (onglet de la barre du bas) : signaler une absence (V05-15, déplacé de l'accueil), les courriels
// d'annonces (V06-08 : consentement par église, LCAP) et se déconnecter.
// V06-20 · La carte de membre (planche « fiche ») : initiales (la photo arrive avec V06-23), nom, statut, tribu, date
//   d'arrivée (mois et année), l'église et son logo. Lue par my_member_card : la sienne seulement.
// Lot 26 · Trois onglets (planche « fiche ») : Parcours (V06-22), Enregistrés et Fiche (V06-25). L'onglet est dans
//   l'adresse (?onglet=), rendu par le serveur : il marche sans JavaScript et « retour » revient au précédent.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.moi");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function MoiPage({
  searchParams,
}: {
  searchParams: Promise<{ onglet?: string }>;
}) {
  const demande = (await searchParams).onglet;
  const onglet: Onglet = ONGLETS.includes(demande as Onglet) ? (demande as Onglet) : "parcours";
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [t, tc, format, supabase] = await Promise.all([
    getTranslations("fidele.moi"),
    getTranslations("fidele.moi.courriels"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, community.id) : null;
  // Lot F · Les lectures de « Moi » partent en même temps
  const rien = Promise.resolve({ data: null });
  const [{ data: cartes }, { data: preferences }, { data: absenceChurches }] = await Promise.all([
    supabase && eglise ? supabase.rpc("my_member_card", { p_church: eglise }) : rien,
    supabase ? supabase.rpc("my_email_preferences", { p_community: community.id }) : rien,
    // Le lien n'apparaît que si la personne peut signaler une absence (module Suivi pastoral actif dans son église)
    supabase ? supabase.rpc("my_absence_churches", { p_community: community.id }) : rien,
  ]);
  const carte = cartes?.[0] ?? null;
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
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <header className="flex items-center justify-between gap-3 pt-4">
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
          {/* L'engrenage (planche « fiche ») : les réglages, dont les notifications (lot 24) */}
          <Link
            href="/moi/reglages"
            aria-label={t("reglages")}
            className="flex size-button shrink-0 items-center justify-center rounded-full bg-muted text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="settings" className="size-5.5" />
          </Link>
        </header>
        {carte !== null ? (
          <section
            aria-label={t("carte.titre")}
            className="flex flex-col gap-1.5 rounded-3xl bg-brand-dark px-5 pt-5 pb-4 text-brand-foreground"
          >
            <div className="flex items-start justify-between gap-3">
              <span
                aria-hidden="true"
                className="flex size-14 items-center justify-center rounded-full bg-brand-foreground text-title font-extrabold text-brand-dark"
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
            <p className="mt-2 text-greeting font-extrabold">
              {carte.first_name} {carte.last_name}
            </p>
            <p className="text-copy">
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
            <p className="mt-3 border-t border-brand-foreground/20 pt-3 text-small">
              {carte.church_name}
            </p>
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
              className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
            >
              {ONGLETS.map((o) => (
                <Link
                  key={o}
                  href={o === "parcours" ? "/moi" : `/moi?onglet=${o}`}
                  aria-current={onglet === o ? "page" : undefined}
                  className={`flex min-h-button items-center justify-center rounded-lg text-small font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                    onglet === o ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                >
                  {t(`onglets.${o}`)}
                </Link>
              ))}
            </nav>
            {onglet === "parcours" && <OngletParcours eglise={eglise} />}
            {onglet === "enregistres" && <OngletEnregistres eglise={eglise} fuseau={fuseau} />}
            {onglet === "fiche" && <OngletFiche eglise={eglise} fuseau={fuseau} />}
          </>
        )}
        {!!absenceChurches?.length && (
          <Link
            href="/absences"
            className="flex min-h-button items-center rounded-card border border-border bg-card p-4 font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("absences")}
          </Link>
        )}
        {(preferences ?? []).length > 0 && (
          <section
            aria-labelledby="moi-courriels"
            className="flex flex-col gap-3 rounded-card border border-border bg-card p-4"
          >
            <h2 id="moi-courriels" className="text-title font-bold text-foreground">
              {tc("titre")}
            </h2>
            <p className="text-small text-muted-foreground">{tc("texte")}</p>
            {(preferences ?? []).map((p) => (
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
      </main>
    </>
  );
}
