import {
  correspondAuNom,
  dateCivile,
  FOLLOW_UP_STATES,
  MEMBERSHIP_STATUSES,
  type FollowUpState,
  type PeopleFilter,
} from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { initials } from "../../../../lib/admin/menu";
import { PASTILLE_STATUT } from "../../../../lib/admin/pastilles";
import type { ActiveChurchAuthority, AdminChurch } from "../../../../lib/auth";

// Lot P6 · P6-05 · Le contenu de la liste des fidèles (V03-08), rendu sous <Suspense> par page.tsx APRÈS les
// vérifications (église active, session, rôle accueil) : ce composant ne redirige jamais. Ses lectures (appartenances,
// adhésions, tribus, départements, puis les fiches) passent par la RLS, comme avant.
const LISTE =
  "h-button rounded-field border border-input bg-background px-3 text-item text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
// Lot D3 · La colonne « Suivi » (planche « fideles ») : les mêmes états et couleurs que « Fidèles à suivre »
const SUIVI: Record<
  FollowUpState,
  { cle: "toCall" | "toWelcome" | "callDone" | "visitDone"; classe: string }
> = {
  // Les mêmes couleurs que le suivi pastoral (statusChip de la planche)
  to_call: { cle: "toCall", classe: "bg-orange-50 text-orange-800" },
  to_welcome: { cle: "toWelcome", classe: "bg-brand-secondary/15 text-yellow-800" },
  call_done: { cle: "callDone", classe: "bg-primary/10 text-brand-dark" },
  visit_done: { cle: "visitDone", classe: "bg-primary/10 text-brand-dark" },
};
const estEtatSuivi = (v: string | null): v is FollowUpState =>
  v !== null && (FOLLOW_UP_STATES as readonly string[]).includes(v);

export async function ContenuFideles({
  supabase,
  eglise,
  autorite,
  filtre,
}: {
  supabase: SessionClient;
  eglise: AdminChurch;
  autorite: ActiveChurchAuthority | null;
  filtre: PeopleFilter;
}) {
  const [t, ts, format] = await Promise.all([
    getTranslations("admin.fideles"),
    getTranslations("admin.followUp"),
    getFormatter(),
  ]);
  const [
    { data: appartenances },
    { data: adhesions },
    { data: tribus },
    { data: departements },
    { data: activites },
  ] = await Promise.all([
    // V05-10 : « Parti » montre les fiches archivées (pour les retrouver et les restaurer) ; sinon, les actives
    filtre.statut === "left"
      ? supabase
          .from("memberships")
          .select("id, person_id, status")
          .eq("church_id", eglise.id)
          .not("archived_at", "is", null)
      : supabase
          .from("memberships")
          .select("id, person_id, status")
          .eq("church_id", eglise.id)
          .is("archived_at", null),
    supabase
      .from("group_members")
      .select("membership_id, group_type, group_id")
      .eq("church_id", eglise.id)
      .eq("status", "active"),
    supabase
      .from("tribes")
      .select("id, name")
      .eq("church_id", eglise.id)
      .is("archived_at", null)
      .order("name"),
    supabase.from("departments").select("id, name").eq("church_id", eglise.id),
    // Lot D3 · Dernière présence et état du suivi, en un appel (la RLS de la personne connectée décide)
    supabase.rpc("admin_people_activity", { p_church: eglise.id }),
  ]);
  const activite = new Map((activites ?? []).map((a) => [a.membership_id, a] as const));
  // Le suivi est réservé au pasteur et au responsable de tribu (follow_up_list) : la colonne n'est montrée qu'à eux
  const voitSuivi = autorite?.roles.some((r) => r === "pastor" || r === "tribe_leader") ?? false;
  const { data: fiches } = await supabase
    .from("persons")
    .select("id, first_name, last_name, sex")
    .in(
      "id",
      (appartenances ?? []).map((a) => a.person_id),
    );

  const fiche = new Map((fiches ?? []).map((f) => [f.id, f] as const));
  const nomTribu = new Map((tribus ?? []).map((g) => [g.id, g.name] as const));
  const nomDepartement = new Map((departements ?? []).map((g) => [g.id, g.name] as const));
  const lignes = (appartenances ?? [])
    .map((a) => {
      const f = fiche.get(a.person_id);
      if (!f) return null;
      const siennes = (adhesions ?? []).filter((g) => g.membership_id === a.id);
      const tribu = siennes.find((g) => g.group_type === "tribe")?.group_id ?? null;
      return {
        id: a.id,
        prenom: f.first_name,
        nom: f.last_name,
        complet: `${f.first_name} ${f.last_name}`,
        sexe: f.sex,
        statut: a.status,
        tribu,
        derniere: activite.get(a.id)?.last_seen_at ?? null,
        suivi: activite.get(a.id)?.follow_up ?? null,
        departements: siennes
          .filter((g) => g.group_type === "department")
          .map((g) => nomDepartement.get(g.group_id) ?? "")
          .filter(Boolean),
      };
    })
    .filter((l) => l !== null)
    .sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, "fr"));
  const anneeDe = (d: Date) => dateCivile(d, eglise.timezone).slice(0, 4);
  const affichees = lignes.filter(
    (l) =>
      correspondAuNom(filtre.q, l.prenom, l.nom) &&
      (filtre.statut === undefined || l.statut === filtre.statut) &&
      (filtre.tribu === undefined ||
        (filtre.tribu === "aucune" ? l.tribu === null : l.tribu === filtre.tribu)),
  );

  return (
    <>
      {/* Lot D3 · Planche « fideles » : le titre à gauche, les actions à droite ; la recherche et les filtres sur une
          ligne en dessous */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
          <p className="text-small text-muted-foreground">
            {t("compte", { affichees: affichees.length, total: lignes.length })}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {(autorite?.isSuperAdmin ||
            autorite?.roles.some((r) => r === "welcome" || r === "pastor")) && (
            <Link
              prefetch={false}
              href="/admin/fideles/ajouter"
              data-touche="principal"
              className="order-last flex min-h-button items-center gap-2 rounded-button bg-primary px-4 text-small font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon name="plus" className="size-4.5" />
              {(await getTranslations("admin.welcome"))("title")}
            </Link>
          )}

          {(autorite?.isSuperAdmin ||
            autorite?.roles.some((r) => r === "welcome" || r === "pastor")) && (
            <Link
              prefetch={false}
              href="/admin/fideles/inviter"
              data-touche="contour"
              className="flex min-h-button items-center gap-2 rounded-button border border-border bg-card px-4 text-small font-semibold text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon name="mail" className="size-4.5" />
              {(await getTranslations("admin.memberInvitation"))("title")}
            </Link>
          )}
        </div>
      </div>

      <form method="get" className="flex flex-wrap items-center gap-3 lg:flex-nowrap" role="search">
        <label className="relative flex min-w-60 flex-1 items-center">
          <span className="sr-only">{t("recherche")}</span>
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 size-4.5 text-muted-foreground"
          />
          <Input
            name="q"
            type="search"
            defaultValue={filtre.q}
            placeholder={t("recherche")}
            maxLength={60}
            className="pl-10"
          />
        </label>
        <label className="flex items-center gap-2 text-small text-foreground">
          {t("tribu")}
          <select name="tribu" defaultValue={filtre.tribu ?? ""} className={LISTE}>
            <option value="">{t("toutes")}</option>
            {(tribus ?? []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
            <option value="aucune">{t("sansTribu")}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-small text-foreground">
          {t("appartenance")}
          <select name="statut" defaultValue={filtre.statut ?? ""} className={LISTE}>
            <option value="">{t("tous")}</option>
            {MEMBERSHIP_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`statuts.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline">
          {t("filtrer")}
        </Button>
      </form>
      <p className="text-small text-muted-foreground">{t("archivees")}</p>

      <section className="overflow-x-auto rounded-card border border-card-line bg-card p-4">
        {affichees.length === 0 ? (
          <p className="p-2 text-item text-muted-foreground">{t("aucune")}</p>
        ) : (
          <table className="w-full min-w-2xl border-collapse text-left text-small">
            <thead>
              <tr className="border-b border-border text-meta text-muted-foreground">
                <th scope="col" className="px-2.5 py-2.25 font-medium whitespace-nowrap">
                  {t("colonnes.nom")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 font-medium whitespace-nowrap">
                  {t("colonnes.sexe")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 font-medium whitespace-nowrap">
                  {t("colonnes.appartenance")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 font-medium whitespace-nowrap">
                  {t("colonnes.tribu")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 font-medium whitespace-nowrap">
                  {t("colonnes.departements")}
                </th>
                <th scope="col" className="px-2.5 py-2.25 font-medium whitespace-nowrap">
                  {t("colonnes.presence")}
                </th>
                {voitSuivi && (
                  <th scope="col" className="px-2.5 py-2.25 font-medium whitespace-nowrap">
                    {t("colonnes.suivi")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {affichees.map((l) => (
                <tr key={l.id} className="border-b border-border/60 last:border-b-0">
                  <th scope="row" className="px-2 py-1 font-semibold text-foreground">
                    <Link
                      prefetch={false}
                      href={`/admin/fideles/${l.id}`}
                      className="flex min-h-button items-center gap-3 rounded-md hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-meta font-bold text-brand-dark"
                      >
                        {initials(l.prenom, l.nom)}
                      </span>
                      {l.complet}
                    </Link>
                  </th>
                  <td className="px-2 py-1 text-foreground">
                    {l.sexe ? t(`sexesCourts.${l.sexe as "male" | "female"}`) : t("aucun")}
                  </td>
                  <td className="px-2 py-1">
                    <span
                      className={`rounded-tag px-2.5 py-0.5 text-tag font-medium whitespace-nowrap ${PASTILLE_STATUT[l.statut] ?? ""}`}
                    >
                      {t(`statuts.${l.statut}`)}
                    </span>
                  </td>
                  <td className="px-2 py-1 text-foreground">
                    {l.tribu ? (nomTribu.get(l.tribu) ?? t("aucun")) : t("aucun")}
                  </td>
                  <td className="px-2 py-1 text-muted-foreground">
                    {l.departements.length > 0 ? l.departements.join(", ") : t("aucun")}
                  </td>
                  <td className="px-2 py-1 whitespace-nowrap text-muted-foreground">
                    {l.derniere
                      ? format.dateTime(new Date(l.derniere), {
                          day: "numeric",
                          month: "short",
                          // L'année seulement quand ce n'est pas celle en cours (« 25 oct. », planche)
                          ...(anneeDe(new Date(l.derniere)) === anneeDe(new Date())
                            ? {}
                            : { year: "numeric" as const }),
                          timeZone: eglise.timezone,
                        })
                      : t("aucun")}
                  </td>
                  {voitSuivi && (
                    <td className="px-2 py-1">
                      {estEtatSuivi(l.suivi) ? (
                        <span
                          className={`rounded-tag px-2.5 py-0.5 text-tag font-medium whitespace-nowrap ${SUIVI[l.suivi].classe}`}
                        >
                          {ts(`states.${SUIVI[l.suivi].cle}`)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{t("aucun")}</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
