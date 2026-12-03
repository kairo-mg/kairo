import { FOLLOW_UP_STATES, followUpFilterSchema, type FollowUpState } from "@kairo/core";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { cloreSuivi } from "./actions";

// V05-05 · « Fidèles à suivre » (planche « suivi-admin ») : pour le pasteur et le responsable de tribu, les personnes
// de LEUR périmètre à appeler (alerte d'absence ouverte) ou à accueillir (nouveaux venus des 30 derniers jours). L'état
// vient du journal des visites et appels (V05-04). La base choisit les lignes (follow_up_list) : une projection
// minimale, jamais le contenu d'une note ni d'une visite. Ton bienveillant (règle 16) : aucun classement.
// Écart voulu avec la planche : l'état n'est pas une liste déroulante modifiable ; il se déduit des appels et visites
// notés sur la fiche (un seul endroit à tenir à jour), et « Clore le suivi » termine une absence.

const ETATS: Record<FollowUpState, "toCall" | "toWelcome" | "callDone" | "visitDone"> = {
  to_call: "toCall",
  to_welcome: "toWelcome",
  call_done: "callDone",
  visit_done: "visitDone",
};
// Les états « à faire » en couleur d'alerte douce, les autres en neutre
const PASTILLE: Record<FollowUpState, string> = {
  to_call: "bg-warning/15 text-foreground",
  to_welcome: "bg-primary/10 text-foreground",
  call_done: "bg-muted text-muted-foreground",
  visit_done: "bg-muted text-muted-foreground",
};

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.followUp"),
  ]);
  return {
    title: `${t("title")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

type Props = { searchParams: Promise<{ etat?: string | string[] }> };

export default async function SuiviPage({ searchParams }: Props) {
  const [acces, autorite, supabase] = await Promise.all([
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getServerSupabase(),
  ]);
  if (
    !acces.ok ||
    supabase === null ||
    !autorite?.roles.some((role) => role === "pastor" || role === "tribe_leader")
  )
    notFound();
  const { data: actif } = await supabase.rpc("has_module", {
    p_church: acces.eglise.id,
    p_key: "pastoral_care",
  });
  if (!actif) notFound();

  const filtre = followUpFilterSchema.parse((await searchParams).etat);
  const [{ data, error }, t, tf, format] = await Promise.all([
    supabase.rpc("follow_up_list", { p_church: acces.eglise.id }),
    getTranslations("admin.followUp"),
    getTranslations("admin.formulaires"),
    getFormatter(),
  ]);
  if (error !== null) notFound();
  const lignes = (data ?? []).filter((l) => filtre === undefined || l.state === filtre);
  const date = (jour: string) =>
    format.dateTime(new Date(`${jour}T12:00:00Z`), { dateStyle: "long", timeZone: "UTC" });

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="text-display font-semibold text-foreground">{t("title")}</h1>
        <p className="text-item text-muted-foreground">{t("help")}</p>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <span className="inline-flex h-8 items-center rounded-full bg-muted px-3 text-small font-semibold text-muted-foreground">
          {t("confidential")}
        </span>
        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
          {t("filterLabel")}
          <select
            name="etat"
            defaultValue={filtre ?? ""}
            className="h-button rounded-field border border-input bg-background px-3 text-item font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">{t("filterAll")}</option>
            {FOLLOW_UP_STATES.map((etat) => (
              <option key={etat} value={etat}>
                {t(`states.${ETATS[etat]}`)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-button rounded-button border border-input bg-background px-4 text-small font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("filterButton")}
        </button>
      </form>

      <section
        aria-labelledby="suivi-liste"
        className="rounded-card border border-card-line bg-card p-4"
      >
        <h2 id="suivi-liste" className="sr-only">
          {t("title")}
        </h2>
        {lignes.length === 0 ? (
          <p className="py-6 text-center text-item text-muted-foreground">
            {filtre === undefined ? t("empty") : t("emptyFilter")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-xl text-left text-item">
              <thead>
                <tr className="border-b border-border text-small text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {t("columns.person")}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {t("columns.tribe")}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {t("columns.reason")}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {t("columns.state")}
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    {t("columns.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => {
                  const nom = `${l.first_name} ${l.last_name}`;
                  const etat = l.state as FollowUpState;
                  return (
                    <tr key={l.membership_id} className="border-b border-border last:border-b-0">
                      <td className="py-3 pr-3 font-semibold">
                        <Link
                          prefetch={false}
                          href={`/admin/fideles/${l.membership_id}`}
                          aria-label={t("openFile", { name: nom })}
                          className="inline-flex min-h-button items-center text-primary hover:underline"
                        >
                          {nom}
                        </Link>
                      </td>
                      <td className="py-3 pr-3">{l.tribe_name ?? t("noTribe")}</td>
                      <td className="py-3 pr-3 text-muted-foreground">
                        {l.reason === "absence"
                          ? t("reasons.absence", { count: l.weeks_absent ?? 0 })
                          : t("reasons.newcomer", { date: date(l.since) })}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-small font-semibold ${PASTILLE[etat]}`}
                        >
                          {t(`states.${ETATS[etat]}`)}
                        </span>
                        {l.last_contact_on && (
                          <span className="block pt-1 text-meta text-muted-foreground">
                            {t("lastContact", { date: date(l.last_contact_on) })}
                          </span>
                        )}
                      </td>
                      <td className="py-3">
                        {l.reason === "absence" && (
                          <FormulaireAdmin
                            action={cloreSuivi}
                            bouton={t("close")}
                            boutonNom={t("closeName", { name: nom })}
                            variant="outline"
                            enLigne
                            messages={{
                              succes: t("closed"),
                              formulaire: tf("erreurFormulaire"),
                              refus: tf("erreurRefus"),
                              deja: tf("erreurTechnique"),
                              lie: tf("erreurTechnique"),
                              technique: tf("erreurTechnique"),
                              enCours: tf("enCours"),
                            }}
                          >
                            <input type="hidden" name="membershipId" value={l.membership_id} />
                          </FormulaireAdmin>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
