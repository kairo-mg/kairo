import { DEPT_JOIN_POLICIES, MEMBERSHIP_STEP_KEYS } from "@kairo/core";
import type { Metadata } from "next";
import { Switch } from "@kairo/ui/components/switch";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { PASTILLE_STATUT } from "../../../../lib/admin/pastilles";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { enregistrerAdhesion, enregistrerEtapes } from "./actions";

// V05-08 · « Statuts et parcours » (planche « statuts ») : les statuts, le nombre de personnes de chacun (aucun nom), et
// les étapes exigées pour devenir membre. Lisible par le pasteur et le super admin ; modifiable par le super admin et le
// pasteur principal (la base le refuse aux autres). « Rejoindre un département » se règle ici aussi, comme sur la planche.
export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.statuts"),
  ]);
  return {
    title: `${t("titre")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

const STATUTS = ["visitor", "newcomer", "assembly", "member", "child"] as const;
const CLE_POLITIQUE = {
  all: "all",
  assembly_and_members: "assemblyAndMembers",
  members: "members",
} as const;
const CARTE = "flex flex-col gap-3 rounded-card border border-card-line bg-card px-5 py-4.5";

export default async function StatutsPage() {
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (
    autorite === null ||
    supabase === null ||
    !(autorite.isSuperAdmin || autorite.roles.includes("pastor"))
  )
    notFound();
  const { eglise } = autorite;
  const peutModifier = autorite.isSuperAdmin || autorite.isPrincipalPastor;
  const [{ data: comptes }, { data: reglages }, t, tf, tStatuts] = await Promise.all([
    supabase.rpc("membership_status_counts", { p_church: eglise.id }),
    supabase
      .from("church_settings")
      .select("membership_requirements, dept_join_policy")
      .eq("church_id", eglise.id)
      .maybeSingle(),
    getTranslations("admin.statuts"),
    getTranslations("admin.formulaires"),
    getTranslations("admin.fideles.statuts"),
  ]);
  const exigees = new Set(
    Array.isArray(reglages?.membership_requirements)
      ? reglages.membership_requirements.filter((v): v is string => typeof v === "string")
      : [],
  );
  // Les quatre étapes du catalogue, interrupteur allumé si exigées (lot D1) ; désactivées pour qui ne peut que lire
  const etapes = (lectureSeule: boolean) => (
    <fieldset disabled={lectureSeule} className="flex flex-col">
      <legend className="sr-only">{t("devenirMembre")}</legend>
      {MEMBERSHIP_STEP_KEYS.map((cle) => (
        <label
          key={cle}
          className="flex min-h-button items-center gap-3 border-b border-border py-2 last:border-b-0"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-copy font-medium text-foreground">{t(`etapes.${cle}.nom`)}</span>
            <span className="text-meta text-muted-foreground">{t(`etapes.${cle}.aide`)}</span>
          </span>
          <Switch name="etapes" value={cle} defaultChecked={exigees.has(cle)} />
        </label>
      ))}
    </fieldset>
  );
  const messages = (succes: string) => ({
    succes,
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  });
  // Qui voit « Rejoindre » dans « Mon église » : un choix parmi trois, enregistré dès qu'on le touche
  const politiques = (lectureSeule: boolean) => (
    <fieldset disabled={lectureSeule} className="grid gap-1 rounded-xl bg-muted p-1 sm:grid-cols-3">
      <legend className="sr-only">{t("rejoindreDepartement")}</legend>
      {DEPT_JOIN_POLICIES.map((politique) => (
        <label
          key={politique}
          className="flex min-h-button cursor-pointer items-center justify-center rounded-lg px-3 text-center text-small font-semibold text-zinc-700 has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input
            type="radio"
            name="politique"
            value={politique}
            defaultChecked={reglages?.dept_join_policy === politique}
            className="sr-only"
          />
          {t(`politiques.${CLE_POLITIQUE[politique]}`)}
        </label>
      ))}
    </fieldset>
  );
  const total = (statut: string) => comptes?.find((c) => c.status === statut)?.total ?? 0;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
          <p className="text-copy text-muted-foreground">{t("texte")}</p>
        </div>
      </div>

      <section
        aria-labelledby="statuts-liste"
        className="rounded-card border border-card-line bg-card px-4 py-1.5"
      >
        <h2 id="statuts-liste" className="sr-only">
          {t("titre")}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-180 text-left text-small">
            <thead>
              <tr className="border-b border-border text-meta text-muted-foreground">
                <th scope="col" className="px-2.5 py-2.25 font-medium">
                  {t("colonnes.statut")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 font-medium">
                  {t("colonnes.qui")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 font-medium">
                  {t("colonnes.entree")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 text-right font-medium">
                  {t("colonnes.personnes")}
                </th>
              </tr>
            </thead>
            <tbody>
              {STATUTS.map((statut) => (
                <tr key={statut} className="border-b border-border/60 last:border-b-0">
                  <td className="px-2.5 py-2.5">
                    {/* Lot D3 · Le statut en pastille, comme dans la liste des fidèles (planche « statuts ») */}
                    <span
                      className={`rounded-tag px-2.5 py-0.5 text-tag font-medium whitespace-nowrap ${PASTILLE_STATUT[statut] ?? ""}`}
                    >
                      {tStatuts(statut)}
                    </span>
                  </td>
                  <td className="px-2.5 py-2.5 text-muted-foreground">
                    {t(`lignes.${statut}.qui`)}
                  </td>
                  <td className="px-2.5 py-2.5 text-muted-foreground">
                    {t(`lignes.${statut}.entree`)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums">
                    {total(statut)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <section aria-labelledby="statuts-devenir" className={CARTE}>
          <h2 id="statuts-devenir" className="text-title font-semibold text-foreground">
            {t("devenirMembre")}
          </h2>
          <p className="text-small text-muted-foreground">{t("devenirMembreTexte")}</p>
          {peutModifier ? (
            <FormulaireAdmin
              action={enregistrerEtapes}
              bouton={t("enregistrer")}
              reinitialiser={false}
              auto
              retablirSiErreur
              messages={messages(t("enregistre"))}
            >
              {etapes(false)}
            </FormulaireAdmin>
          ) : (
            <>
              {etapes(true)}
              <p className="text-small text-muted-foreground">{t("lectureSeule")}</p>
            </>
          )}
          <p className="text-meta text-muted-foreground">{t("officialisation")}</p>
        </section>

        <section aria-labelledby="statuts-departements" className={`${CARTE} lg:col-span-2`}>
          <h2 id="statuts-departements" className="text-title font-semibold text-foreground">
            {t("rejoindreDepartement")}
          </h2>
          <p className="text-small text-muted-foreground">{t("rejoindreTexte")}</p>
          {peutModifier ? (
            <FormulaireAdmin
              action={enregistrerAdhesion}
              bouton={t("enregistrer")}
              reinitialiser={false}
              auto
              retablirSiErreur
              messages={messages(t("adhesionEnregistree"))}
            >
              {politiques(false)}
            </FormulaireAdmin>
          ) : (
            politiques(true)
          )}
          <p className="text-meta text-muted-foreground">{t("departementsAide")}</p>
        </section>
      </div>
    </div>
  );
}
