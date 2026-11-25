import { Input } from "@kairo/ui/components/input";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { enregistrerOption, retirerOption } from "./actions";

// V07-01 · « Dons » : pour l'instant, les catégories de dons et les modes de paiement de l'église (planche « dons »,
// réglages), pour le trésorier, le pasteur et le super admin, module Dons actif (règle 11 : menu, page, base). La saisie
// des quêtes et des dons nominatifs arrive ici avec V07-04 (lot 29). Les dons passés gardent une catégorie retirée.
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-border bg-card p-5";
const CHAMP = "flex min-w-0 flex-1 flex-col gap-1 text-small font-semibold text-foreground";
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

export default async function DonsPage() {
  const [acces, autorite, supabase] = await Promise.all([
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getServerSupabase(),
  ]);
  if (!acces.ok || supabase === null || autorite === null) notFound();
  const eglise = acces.eglise;
  const { data: actif } = await supabase.rpc("has_module", {
    p_church: eglise.id,
    p_key: "donations",
  });
  if (
    !actif ||
    !(autorite.isSuperAdmin || autorite.roles.some((r) => r === "treasurer" || r === "pastor"))
  )
    notFound();

  const [t, tf, ...listes] = await Promise.all([
    getTranslations("admin.dons"),
    getTranslations("admin.formulaires"),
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
      <div className="flex flex-col gap-2">
        <h1 className="text-display font-semibold text-foreground">{t("title")}</h1>
        <p className="text-small text-muted-foreground">{t("intro")}</p>
      </div>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
        {TYPES.map(({ kind }, i) => {
          const liste = listes[i]?.data ?? [];
          return (
            <section key={kind} className={CARTE} aria-labelledby={`dons-${kind}`}>
              <h2 id={`dons-${kind}`} className="text-item font-semibold text-foreground">
                {t(`${kind}.titre`)}
              </h2>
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
                <h3 id={`ajouter-${kind}`} className="text-small font-semibold text-foreground">
                  {t(`${kind}.ajouter`)}
                </h3>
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
      <p className="text-small text-muted-foreground">{t("bientot")}</p>
    </div>
  );
}
