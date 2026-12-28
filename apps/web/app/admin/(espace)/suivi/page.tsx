import { FOLLOW_UP_STATES, followUpFilterSchema, type FollowUpState } from "@kairo/core";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { Icon } from "@kairo/ui/components/icon";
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
// Les couleurs des étiquettes de la planche (statusChip) : « à appeler » orange, « à accueillir » doré, le reste aux
// couleurs de l'église. Échelle de Tailwind (règle 10) ; contraste de plus de 4,5 : 1.
const PASTILLE: Record<FollowUpState, string> = {
  to_call: "bg-orange-50 text-orange-800",
  to_welcome: "bg-brand-secondary/15 text-yellow-800",
  call_done: "bg-primary/10 text-brand-dark",
  visit_done: "bg-primary/10 text-brand-dark",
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
  const [{ data, error }, { data: reglages }, t, tf, format] = await Promise.all([
    supabase.rpc("follow_up_list", { p_church: acces.eglise.id }),
    supabase
      .from("church_settings")
      .select("absence_threshold")
      .eq("church_id", acces.eglise.id)
      .maybeSingle(),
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
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("title")}</h1>
        <p className="text-copy text-muted-foreground">
          {t("help", { seuil: reglages?.absence_threshold ?? 2 })}
        </p>
      </div>
      <form method="get" className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1 rounded-tag bg-surface-muted px-1.5 py-0.5 text-tag font-medium text-brand-dark">
          <Icon name="lock" className="size-3" />
          {t("confidential")}
        </span>
        <label className="flex items-center gap-2 text-meta font-medium text-foreground">
          {t("filterLabel")}
          <select
            name="etat"
            defaultValue={filtre ?? ""}
            className="h-button w-auto rounded-md border border-input bg-card px-2.5 text-small font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          data-touche="contour"
          className="h-button rounded-button border border-border bg-card px-3 text-small font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("filterButton")}
        </button>
      </form>

      <section
        aria-labelledby="suivi-liste"
        className="rounded-card border border-card-line bg-card px-4 py-2"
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
            <table className="w-full min-w-180 text-left text-small">
              <thead>
                <tr className="border-b border-border text-meta text-muted-foreground">
                  <th scope="col" className="px-2.5 py-2.25 font-medium">
                    {t("columns.person")}
                  </th>
                  <th scope="col" className="px-2.5 py-2.25 font-medium">
                    {t("columns.tribe")}
                  </th>
                  <th scope="col" className="px-2.5 py-2.25 font-medium">
                    {t("columns.reason")}
                  </th>
                  <th scope="col" className="px-2.5 py-2.25 font-medium">
                    {t("columns.state")}
                  </th>
                  <th scope="col" className="px-2.5 py-2.25 font-medium">
                    {t("columns.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => {
                  const nom = `${l.first_name} ${l.last_name}`;
                  const etat = l.state as FollowUpState;
                  return (
                    <tr key={l.membership_id} className="border-b border-border/60 last:border-b-0">
                      <td className="px-2.5 py-2.5 font-semibold">
                        <Link
                          prefetch={false}
                          href={`/admin/fideles/${l.membership_id}`}
                          aria-label={t("openFile", { name: nom })}
                          className="inline-flex min-h-button items-center text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {nom}
                        </Link>
                      </td>
                      <td className="px-2.5 py-2.5">{l.tribe_name ?? t("noTribe")}</td>
                      <td className="px-2.5 py-2.5 text-muted-foreground">
                        {l.reason === "absence"
                          ? t("reasons.absence", { count: l.weeks_absent ?? 0 })
                          : t("reasons.newcomer", { date: date(l.since) })}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span
                          className={`inline-flex rounded-tag px-1.5 py-0.5 text-tag font-medium ${PASTILLE[etat]}`}
                        >
                          {t(`states.${ETATS[etat]}`)}
                        </span>
                        {l.last_contact_on && (
                          <span className="block pt-1 text-meta text-muted-foreground">
                            {t("lastContact", { date: date(l.last_contact_on) })}
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5">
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
