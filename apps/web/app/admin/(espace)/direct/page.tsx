import { Input } from "@kairo/ui/components/input";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { arreterDirect, enregistrerPlateforme, lancerDirect, retirerPlateforme } from "./actions";

// V06-11 · « Lancer le direct » (planche « media ») : l'équipe média coche les plateformes où le culte est diffusé et
// appuie sur « On est en direct » ; chaque fidèle reçoit une notification (V06-12) et la page Direct montre les liens.
// À côté, les plateformes du direct (planche « parametres ») : VIDES au départ, saisies par l'église (décision 21).
// Écart voulu avec la planche : les plateformes se gèrent ici, avec le bouton, pour que l'équipe média (qui n'a pas
// accès aux paramètres de l'église) puisse corriger un lien un dimanche matin.

const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";
const CHAMP = "flex min-w-0 flex-1 flex-col gap-1 text-small font-semibold text-foreground";

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.direct"),
  ]);
  return {
    title: `${t("title")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function DirectAdminPage() {
  const [acces, autorite, supabase, community] = await Promise.all([
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getServerSupabase(),
    getCurrentCommunity(),
  ]);
  if (!acces.ok || supabase === null || autorite === null || community === null) notFound();
  const eglise = acces.eglise;
  const { data: actif } = await supabase.rpc("has_module", { p_church: eglise.id, p_key: "live" });
  if (
    !actif ||
    !(autorite.isSuperAdmin || autorite.roles.some((r) => r === "media" || r === "pastor"))
  )
    notFound();

  const [{ data: plateformes }, { data: seances }, t, tf, format] = await Promise.all([
    supabase
      .from("live_platforms")
      .select("id,name,url,position")
      .eq("church_id", eglise.id)
      .is("archived_at", null)
      .order("position")
      .order("name"),
    supabase.rpc("current_live_session", { p_church: eglise.id }),
    getTranslations("admin.direct"),
    getTranslations("admin.formulaires"),
    getFormatter(),
  ]);
  const liste = plateformes ?? [];
  const seance = seances?.[0] ?? null;
  const enDirect = seance
    ? liste.filter((p) => seance.platform_ids.includes(p.id)).map((p) => p.name)
    : [];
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
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
        <section className={CARTE} aria-labelledby="lancer">
          <h2 id="lancer" className="text-item font-semibold text-foreground">
            {t("lancer")}
          </h2>
          {seance !== null ? (
            <>
              <p
                role="status"
                className="flex items-center gap-2 rounded-field bg-destructive/10 px-3 py-2.5 text-small font-semibold text-destructive"
              >
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-destructive" />
                {t("enDirectDepuis", {
                  heure: format.dateTime(new Date(seance.started_at), {
                    timeStyle: "short",
                    timeZone: eglise.timezone,
                  }),
                  plateformes: format.list(enDirect),
                })}
              </p>
              <FormulaireAdmin
                action={arreterDirect}
                bouton={t("arreter")}
                variant="outline"
                pleineLargeur
                messages={messages(t("arrete"))}
              />
            </>
          ) : liste.length === 0 ? (
            <p className="text-small text-muted-foreground">{t("aucunePlateforme")}</p>
          ) : (
            <FormulaireAdmin
              action={lancerDirect}
              bouton={t("onEstEnDirect")}
              variant="live"
              pleineLargeur
              reinitialiser={false}
              messages={messages(t("lance"))}
            >
              <fieldset className="flex flex-col gap-1">
                <legend className="pb-2 text-small text-muted-foreground">{t("cochez")}</legend>
                {liste.map((p) => (
                  <label
                    key={p.id}
                    className="flex min-h-button items-center gap-3 border-b border-border text-item text-foreground last:border-b-0"
                  >
                    <input
                      type="checkbox"
                      name="plateformes"
                      value={p.id}
                      defaultChecked
                      className="size-5 accent-primary"
                    />
                    <span className="flex-1 font-medium">{p.name}</span>
                  </label>
                ))}
              </fieldset>
            </FormulaireAdmin>
          )}
          <div className="flex flex-col gap-2">
            <span className="text-meta font-bold tracking-wider text-muted-foreground uppercase">
              {t("apercu")}
            </span>
            <div className="flex flex-col gap-0.5 rounded-field border border-border px-3.5 py-3">
              <span className="text-small font-semibold text-foreground">{community.name}</span>
              <span className="text-small text-muted-foreground">
                {t("apercuTexte", {
                  plateformes: format.list(seance !== null ? enDirect : liste.map((p) => p.name)),
                })}
              </span>
            </div>
          </div>
        </section>

        <section className={CARTE} aria-labelledby="plateformes">
          <h2 id="plateformes" className="text-item font-semibold text-foreground">
            {t("plateformes")}
          </h2>
          {liste.length === 0 ? (
            <p className="text-small text-muted-foreground">{t("videAuDepart")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {liste.map((p) => (
                <li key={p.id} className="flex min-w-0 flex-col gap-2 py-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-semibold text-foreground">{p.name}</span>
                    <span className="min-w-0 flex-1 font-mono text-small break-all text-muted-foreground">
                      {p.url}
                    </span>
                  </div>
                  <details className="group">
                    <summary className="inline-flex min-h-button cursor-pointer items-center text-small font-semibold text-primary">
                      {t("modifierNom", { nom: p.name })}
                    </summary>
                    <div className="flex flex-col gap-3 pt-2">
                      <FormulaireAdmin
                        action={enregistrerPlateforme}
                        bouton={t("enregistrer")}
                        reinitialiser={false}
                        messages={messages(t("enregistre"))}
                      >
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="position" value={p.position} />
                        <label className={CHAMP}>
                          {t("nom")}
                          <Input name="nom" defaultValue={p.name} required maxLength={40} />
                        </label>
                        <label className={CHAMP}>
                          {t("lien")}
                          <Input
                            name="lien"
                            type="url"
                            defaultValue={p.url}
                            required
                            maxLength={500}
                            pattern="https://.*"
                          />
                        </label>
                      </FormulaireAdmin>
                      <FormulaireAdmin
                        action={retirerPlateforme}
                        bouton={t("retirer")}
                        boutonNom={t("retirerNom", { nom: p.name })}
                        confirmation={{
                          bouton: tf("confirmerRetrait"),
                          boutonNom: tf("confirmerNom", {
                            action: t("retirerNom", { nom: p.name }),
                          }),
                          annuler: tf("annuler"),
                        }}
                        variant="outline"
                        enLigne
                        messages={messages(t("retiree"))}
                      >
                        <input type="hidden" name="id" value={p.id} />
                      </FormulaireAdmin>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <div role="group" aria-labelledby="ajouter-plateforme" className="flex flex-col gap-3">
            <h3 id="ajouter-plateforme" className="text-small font-semibold text-foreground">
              {t("ajouter")}
            </h3>
            <FormulaireAdmin
              action={enregistrerPlateforme}
              bouton={t("ajouterBouton")}
              messages={messages(t("ajoutee"))}
            >
              <input type="hidden" name="position" value={liste.length} />
              <label className={CHAMP}>
                {t("nom")}
                <Input name="nom" required maxLength={40} placeholder={t("nomExemple")} />
              </label>
              <label className={CHAMP}>
                {t("lien")}
                <Input
                  name="lien"
                  type="url"
                  required
                  maxLength={500}
                  pattern="https://.*"
                  placeholder={t("lienExemple")}
                />
              </label>
            </FormulaireAdmin>
          </div>
        </section>
      </div>
    </div>
  );
}
