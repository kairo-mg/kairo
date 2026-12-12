import { ajouterJours, dateCivile, hasModule, periodeSchema } from "@kairo/core";
import { Input } from "@kairo/ui/components/input";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority, getAdminContext } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { enregistrerOption, retirerOption } from "./actions";
import { RegistreDons } from "./registre";
import { SaisieDons } from "./saisie";

// « Dons » (planche « dons »), pour le trésorier, le pasteur et le super admin, module Dons actif (règle 11 : menu, page,
// base) :
//  - V07-04 · la saisie des quêtes d'un culte et des dons nominatifs : le trésorier seulement ;
//  - V07-03 · les totaux et le registre de la période (?du=&au=, 30 jours par défaut, un an au plus) : chacun voit ce
//    que la base lui permet, le nom du donateur seulement à qui lit les dons nominatifs ;
//  - V07-01 · les catégories de dons et les modes de paiement (une catégorie retirée reste sur les dons passés).
// Lot P6 · P6-05 · Les vérifications d'abord (accès, rôle, module Dons lu dans le contexte déjà chargé par le gabarit :
// un aller-retour de moins), le 404 reste vrai ; puis la page, où la saisie et le registre, qui lisent la base,
// arrivent chacun sous <Suspense> avec leur squelette.
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";
const CHAMP = "flex min-w-0 flex-1 flex-col gap-1.5 text-meta font-medium text-foreground";
const TYPES = [
  { kind: "category", table: "donation_categories" },
  { kind: "method", table: "payment_methods" },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([getCurrentCommunity(), getTranslations("admin.dons")]);
  return {
    title: `${t("title")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function DonsPage({
  searchParams,
}: {
  searchParams: Promise<{ du?: string; au?: string; donateur?: string }>;
}) {
  const params = await searchParams;
  const [acces, autorite, contexte, supabase] = await Promise.all([
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getAdminContext(),
    getServerSupabase(),
  ]);
  if (!acces.ok || supabase === null || autorite === null || contexte === null) notFound();
  const eglise = acces.eglise;
  if (
    !hasModule(contexte.modules, "donations") ||
    !(autorite.isSuperAdmin || autorite.roles.some((r) => r === "treasurer" || r === "pastor"))
  )
    notFound();

  const [t, tf, tg, ...listes] = await Promise.all([
    getTranslations("admin.dons"),
    getTranslations("admin.formulaires"),
    getTranslations("admin.gabarit"),
    ...TYPES.map(({ table }) =>
      supabase
        .from(table)
        .select("id,name,position")
        .eq("church_id", eglise.id)
        .is("archived_at", null)
        .order("position")
        .order("name"),
    ),
  ]);
  const aujourdhui = dateCivile(new Date(), eglise.timezone);
  const demandee = periodeSchema.safeParse({ du: params.du, au: params.au });
  const periode = demandee.success
    ? demandee.data
    : { du: ajouterJours(aujourdhui, -30), au: aujourdhui };
  const tresorier = autorite.roles.includes("treasurer");
  const options = (i: number) => (listes[i]?.data ?? []).map((o) => ({ id: o.id, name: o.name }));
  const messages = (succes: string) => ({
    succes,
    formulaire: t("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: t("erreurDeja"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  });

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("title")}</h1>
          <p className="text-copy text-muted-foreground">{t("intro")}</p>
        </div>
      </div>
      {tresorier && (
        <Suspense
          key={`saisie-${params.donateur ?? ""}`}
          fallback={<SqueletteCarte libelle={tg("chargement")} hauteur="h-96" />}
        >
          <SaisieDons
            supabase={supabase}
            eglise={eglise.id}
            timeZone={eglise.timezone}
            aujourdhui={aujourdhui}
            categories={options(0)}
            modes={options(1)}
            recherche={typeof params.donateur === "string" ? params.donateur.slice(0, 80) : ""}
          />
        </Suspense>
      )}
      <Suspense
        key={`registre-${periode.du}-${periode.au}`}
        fallback={<SqueletteCarte libelle={tg("chargement")} hauteur="h-80" />}
      >
        <RegistreDons
          supabase={supabase}
          eglise={eglise.id}
          du={periode.du}
          au={periode.au}
          tresorier={tresorier}
        />
      </Suspense>
      <h2 className="text-title font-semibold text-foreground">{t("reglages")}</h2>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
        {TYPES.map(({ kind }, i) => {
          const liste = listes[i]?.data ?? [];
          return (
            <section key={kind} className={CARTE} aria-labelledby={`dons-${kind}`}>
              <h3 id={`dons-${kind}`} className="text-item font-semibold text-foreground">
                {t(`${kind}.titre`)}
              </h3>
              {liste.length === 0 ? (
                <p className="text-small text-muted-foreground">{t(`${kind}.vide`)}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {liste.map((o) => (
                    <li key={o.id} className="flex min-w-0 flex-col gap-2 py-3">
                      <span className="font-semibold text-foreground">{o.name}</span>
                      <details>
                        <summary className="inline-flex min-h-button cursor-pointer items-center text-small font-semibold text-primary">
                          {t("modifierNom", { nom: o.name })}
                        </summary>
                        <div className="flex flex-col gap-3 pt-2">
                          <FormulaireAdmin
                            action={enregistrerOption}
                            bouton={t("enregistrer")}
                            reinitialiser={false}
                            messages={messages(t("enregistre"))}
                          >
                            <input type="hidden" name="kind" value={kind} />
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="position" value={o.position} />
                            <label className={CHAMP}>
                              {t("nom")}
                              <Input name="nom" defaultValue={o.name} required maxLength={60} />
                            </label>
                          </FormulaireAdmin>
                          <FormulaireAdmin
                            action={retirerOption}
                            bouton={t("retirer")}
                            boutonNom={t("retirerNom", { nom: o.name })}
                            confirmation={{
                              bouton: tf("confirmerRetrait"),
                              boutonNom: tf("confirmerNom", {
                                action: t("retirerNom", { nom: o.name }),
                              }),
                              annuler: tf("annuler"),
                            }}
                            variant="outline"
                            enLigne
                            messages={messages(t("retiree"))}
                          >
                            <input type="hidden" name="kind" value={kind} />
                            <input type="hidden" name="id" value={o.id} />
                          </FormulaireAdmin>
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
              <div role="group" aria-labelledby={`ajouter-${kind}`} className="flex flex-col gap-3">
                <h4 id={`ajouter-${kind}`} className="text-small font-semibold text-foreground">
                  {t(`${kind}.ajouter`)}
                </h4>
                <FormulaireAdmin
                  action={enregistrerOption}
                  bouton={t(`${kind}.ajouterBouton`)}
                  messages={messages(t("ajoutee"))}
                >
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="position" value={liste.length + 1} />
                  <label className={CHAMP}>
                    {t("nom")}
                    <Input name="nom" required maxLength={60} placeholder={t(`${kind}.exemple`)} />
                  </label>
                </FormulaireAdmin>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// La forme d'une carte qui se prépare (saisie, registre) : un titre, des lignes
function SqueletteCarte({ libelle, hauteur }: { libelle: string; hauteur: "h-80" | "h-96" }) {
  return (
    <ZoneEnChargement libelle={libelle} className={CARTE}>
      <Squelette className="h-6 w-48 rounded-chip" />
      <Squelette className={`${hauteur} w-full`} />
    </ZoneEnChargement>
  );
}
