import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../lib/auth";
import { getCurrentCommunity } from "../../lib/community";
import { getServerSupabase } from "../../lib/supabase/server";
import { FormulaireAdmin } from "../admin/(espace)/formulaire-admin";
import { BarreFidele } from "../barre-fidele";
import { changerCourriels } from "./actions";

// V06-01 · « Moi » (onglet de la barre du bas). Pour l'instant : signaler une absence (V05-15, déplacé de l'accueil),
// les courriels d'annonces (V06-08 : consentement par église, LCAP) et se déconnecter. La carte de membre, la série, le parcours, la fiche modifiable et les réglages s'ajoutent avec leurs
// tâches de la 0.6.0 (lots 25 et 26).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.moi");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function MoiPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");
  const [t, tc, supabase] = await Promise.all([
    getTranslations("fidele.moi"),
    getTranslations("fidele.moi.courriels"),
    getServerSupabase(),
  ]);
  const { data: preferences } = supabase
    ? await supabase.rpc("my_email_preferences", { p_community: community.id })
    : { data: [] };
  const messages = {
    succes: tc("fait"),
    formulaire: tc("erreur"),
    refus: tc("erreur"),
    deja: tc("erreur"),
    lie: tc("erreur"),
    technique: tc("erreur"),
    enCours: tc("enCours"),
  };
  // Le lien n'apparaît que si la personne peut signaler une absence (module Suivi pastoral actif dans son église)
  const { data: absenceChurches } = supabase
    ? await supabase.rpc("my_absence_churches", { p_community: community.id })
    : { data: [] };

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
        <p className="text-item font-semibold text-foreground">
          {person.firstName} {person.lastName}
        </p>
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
      <BarreFidele />
    </>
  );
}
