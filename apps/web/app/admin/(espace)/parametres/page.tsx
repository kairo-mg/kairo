import { Button } from "@kairo/ui/components/button";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { ajouterMembreFormation, enregistrerReglages } from "./actions";
import { candidatsFormationSchema, ROLES_FORMATION } from "@kairo/core";

// V03-14 · Paramètres de l'église ACTIVE (planche v1.6, écran « parametres ») : le seul endroit où l'église règle ses
// seuils (décision 21 ; jamais la console, décision 20). Seuil d'absence, adhésion aux départements, et durée de
// conservation des notes : modifiable par le PASTEUR PRINCIPAL seulement (désactivée pour les autres ; la base le
// refuse de toute façon, par un déclencheur).
// Les cartes de la planche qui viennent avec leur module (catégories de dons, plateformes du direct, cultes réguliers)
// s'ajouteront ici avec leur tâche (V07-01, V06-11, agenda).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.parametres");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CARTE = "flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5";
// La planche (.kx .field) : libellé de 12 px, graisse 500, au-dessus du champ
const CHAMP = "flex flex-col gap-1.5 text-meta font-medium text-foreground";
const LISTE =
  "h-button w-full rounded-field border border-input bg-card px-2.5 text-small font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
const CLE_POLITIQUE = {
  all: "all",
  assembly_and_members: "assemblyAndMembers",
  members: "members",
} as const;

const CLE_ROLE = {
  pastor: "pastor",
  treasurer: "treasurer",
  welcome: "welcome",
  media: "media",
  super_admin: "superAdmin",
} as const;

export default async function ParametresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) redirect("/admin/connexion");
  const { eglise } = autorite;
  const [t, tf, tm, tr, parametres] = await Promise.all([
    getTranslations("admin.parametres"),
    getTranslations("admin.formulaires"),
    getTranslations("admin.formation"),
    getTranslations("admin.roles.nomsRoles"),
    searchParams,
  ]);
  // V07-12 · L'équipe de formation : les personnes de l'église réelle qui ont un compte (lues dans la base)
  const candidats =
    eglise.isTraining && autorite.isSuperAdmin
      ? candidatsFormationSchema.safeParse(
          (await supabase.rpc("training_candidates", { p_church: eglise.id })).data,
        )
      : null;

  const { data: reglages, error } = await supabase
    .from("church_settings")
    .select("absence_threshold, dept_join_policy, notes_retention_years")
    .eq("church_id", eglise.id)
    .maybeSingle();
  if (error !== null) journaliserErreur("reglages.lecture_refusee", error, "church_settings");

  if ((!autorite.isSuperAdmin && !autorite.isPrincipalPastor) || reglages === null) {
    return (
      <>
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <section className={CARTE}>
          <p className="text-item text-muted-foreground">{t("reserve")}</p>
        </section>
      </>
    );
  }

  const politique = reglages.dept_join_policy as keyof typeof CLE_POLITIQUE;
  const seuils = Array.from({ length: 12 }, (_, i) => i + 1);
  const durees = Array.from({ length: 10 }, (_, i) => i + 1);

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
          <p className="text-copy text-muted-foreground">{t("texte")}</p>
        </div>
      </div>

      <FormulaireAdmin
        action={enregistrerReglages}
        bouton={t("enregistrer")}
        reinitialiser={false}
        messages={{
          succes: t("succes"),
          formulaire: tf("erreurFormulaire"),
          refus: tf("erreurRefus"),
          deja: tf("erreurTechnique"),
          lie: tf("erreurTechnique"),
          technique: tf("erreurTechnique"),
          enCours: tf("enCours"),
        }}
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-labelledby="parametres-eglise" className={CARTE}>
            <h2 id="parametres-eglise" className="text-title font-semibold text-foreground">
              {t("eglise")}
            </h2>
            <dl className="flex flex-col text-copy">
              {(
                [
                  ["nom", eglise.name],
                  ["fuseau", eglise.timezone],
                ] as const
              ).map(([cle, valeur]) => (
                <div
                  key={cle}
                  className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1.5 last:border-b-0"
                >
                  <dt className="text-muted-foreground">{t(cle)}</dt>
                  <dd className="text-right font-semibold text-foreground">{valeur}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby="parametres-suivi" className={CARTE}>
            <h2 id="parametres-suivi" className="text-title font-semibold text-foreground">
              {t("suivi")}
            </h2>
            <label htmlFor="parametres-seuil" className={CHAMP}>
              {t("seuil")}
              <select
                id="parametres-seuil"
                name="absenceThreshold"
                defaultValue={reglages.absence_threshold}
                className={LISTE}
              >
                {seuils.map((n) => (
                  <option key={n} value={n}>
                    {t("seuilOption", { n })}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-meta text-muted-foreground">{t("seuilAide")}</p>
          </section>

          <section aria-labelledby="parametres-adhesion" className={CARTE}>
            <h2 id="parametres-adhesion" className="text-title font-semibold text-foreground">
              {t("adhesion")}
            </h2>
            <label htmlFor="parametres-politique" className={CHAMP}>
              {t("politique")}
              <select
                id="parametres-politique"
                name="deptJoinPolicy"
                defaultValue={politique}
                className={LISTE}
              >
                {(Object.keys(CLE_POLITIQUE) as (keyof typeof CLE_POLITIQUE)[]).map((cle) => (
                  <option key={cle} value={cle}>
                    {t(`politiques.${CLE_POLITIQUE[cle]}`)}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section aria-labelledby="parametres-conservation" className={CARTE}>
            <h2 id="parametres-conservation" className="text-title font-semibold text-foreground">
              {t("conservation")}
            </h2>
            <label htmlFor="parametres-duree" className={CHAMP}>
              {t("conservationChamp")}
              <select
                id="parametres-duree"
                // Désactivée pour les autres : un champ désactivé n'est pas envoyé ; la valeur actuelle l'est (ci-dessous)
                name={autorite.isPrincipalPastor ? "notesRetentionYears" : undefined}
                defaultValue={reglages.notes_retention_years}
                disabled={!autorite.isPrincipalPastor}
                aria-describedby="parametres-duree-aide"
                className={LISTE}
              >
                {durees.map((n) => (
                  <option key={n} value={n}>
                    {t("conservationOption", { n })}
                  </option>
                ))}
              </select>
            </label>
            {!autorite.isPrincipalPastor && (
              <input
                type="hidden"
                name="notesRetentionYears"
                value={reglages.notes_retention_years}
              />
            )}
            <p id="parametres-duree-aide" className="text-meta text-muted-foreground">
              {t("conservationAide")}
            </p>
          </section>
        </div>
      </FormulaireAdmin>

      {/* V07-12 · Le mode formation : l'ouvrir (église réelle) ou y ajouter son équipe (église de formation) */}
      {autorite.isSuperAdmin && !eglise.isTraining && (
        <section aria-labelledby="parametres-formation" className={CARTE}>
          <h2 id="parametres-formation" className="text-title font-semibold text-foreground">
            {tm("carteTitre")}
          </h2>
          <p className="text-copy text-muted-foreground">{tm("carteTexte")}</p>
          {parametres.formation === "refus" && (
            <p role="alert" className="text-small text-destructive">
              {tm("refus")}
            </p>
          )}
          <form action="/admin/mode-formation" method="post">
            <Button type="submit" variant="outline">
              {tm("ouvrir")}
            </Button>
          </form>
        </section>
      )}
      {candidats !== null && (
        <section aria-labelledby="parametres-equipe-formation" className={CARTE}>
          <h2 id="parametres-equipe-formation" className="text-title font-semibold text-foreground">
            {tm("equipeTitre")}
          </h2>
          <p className="text-copy text-muted-foreground">{tm("equipeTexte")}</p>
          {!candidats.success || candidats.data.length === 0 ? (
            <p className="text-small text-muted-foreground">{tm("aucun")}</p>
          ) : (
            <FormulaireAdmin
              action={ajouterMembreFormation}
              bouton={tm("ajouter")}
              messages={{
                succes: tm("succes"),
                formulaire: tf("erreurFormulaire"),
                refus: tf("erreurRefus"),
                deja: tf("erreurTechnique"),
                lie: tf("erreurTechnique"),
                technique: tf("erreurTechnique"),
                enCours: tf("enCours"),
              }}
            >
              <label htmlFor="formation-personne" className={CHAMP}>
                {tm("personne")}
                <select id="formation-personne" name="personne" required className={LISTE}>
                  {candidats.data.map((c) => (
                    <option key={c.person_id} value={c.person_id}>
                      {c.roles.length > 0
                        ? `${c.first_name} ${c.last_name} (${tm("deja", {
                            roles: c.roles
                              .map((r) =>
                                r in CLE_ROLE ? tr(CLE_ROLE[r as keyof typeof CLE_ROLE]) : r,
                              )
                              .join(", "),
                          })})`
                        : `${c.first_name} ${c.last_name}`}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="formation-role" className={CHAMP}>
                {tm("role")}
                <select id="formation-role" name="role" defaultValue="welcome" className={LISTE}>
                  {ROLES_FORMATION.map((r) => (
                    <option key={r} value={r}>
                      {tr(CLE_ROLE[r])}
                    </option>
                  ))}
                </select>
              </label>
            </FormulaireAdmin>
          )}
        </section>
      )}
    </>
  );
}
