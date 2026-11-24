import { usesWelcomeDirectory } from "../../../../lib/admin/visibility";
import { WelcomeDirectory } from "./welcome-directory";
import { correspondAuNom, MEMBERSHIP_STATUSES, peopleFilterSchema } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { initials } from "../../../../lib/admin/menu";
import { getActiveChurch, getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-08 · La liste des fidèles de l'église ACTIVE (planche v1.6, écran « fideles ») : recherche par nom, filtres par
// tribu et par appartenance. La RLS montre à chacun son périmètre (pasteur, super admin, accueil : toute l'église ;
// responsable de tribu : sa tribu ; responsable de département : son département).
// La recherche compare les noms ICI, côté serveur : le texte saisi n'est jamais assemblé dans une requête.
// Colonnes de la planche qui arrivent avec leurs données : « Dernière présence » (0.4.0), « Suivi » (0.5.0) ; boutons
// « Ajouter une fiche » (V03-07), « Exporter en Excel » et « Fusionner des doublons » (plus tard).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.fideles");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const LISTE =
  "h-button rounded-field border border-input bg-background px-3 text-item text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
const PASTILLE: Record<string, string> = {
  member: "bg-primary/10 text-brand-dark",
  assembly: "border border-brand-dark text-brand-dark",
  newcomer: "bg-warning/20 text-foreground",
  visitor: "border border-border text-foreground",
  child: "bg-surface-muted/40 text-foreground",
  transferred: "bg-surface-muted/40 text-foreground",
  left: "bg-surface-muted/40 text-foreground",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function FidelesPage({ searchParams }: Props) {
  const [eglise, supabase] = await Promise.all([getActiveChurch(), getServerSupabase()]);
  if (eglise === null || supabase === null) redirect("/admin/connexion");
  const autorite = await getActiveChurchAuthority();
  const brut = await searchParams;
  if (autorite && usesWelcomeDirectory(autorite))
    return (
      <WelcomeDirectory
        church={eglise}
        query={typeof brut.q === "string" ? brut.q.slice(0, 100) : ""}
      />
    );
  const filtre = peopleFilterSchema.parse({
    q: typeof brut.q === "string" ? brut.q : undefined,
    tribu: typeof brut.tribu === "string" && brut.tribu !== "" ? brut.tribu : undefined,
    statut: typeof brut.statut === "string" && brut.statut !== "" ? brut.statut : undefined,
  });
  const t = await getTranslations("admin.fideles");

  const [{ data: appartenances }, { data: adhesions }, { data: tribus }, { data: departements }] =
    await Promise.all([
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
    ]);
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
        departements: siennes
          .filter((g) => g.group_type === "department")
          .map((g) => nomDepartement.get(g.group_id) ?? "")
          .filter(Boolean),
      };
    })
    .filter((l) => l !== null)
    .sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, "fr"));
  const affichees = lignes.filter(
    (l) =>
      correspondAuNom(filtre.q, l.prenom, l.nom) &&
      (filtre.statut === undefined || l.statut === filtre.statut) &&
      (filtre.tribu === undefined ||
        (filtre.tribu === "aucune" ? l.tribu === null : l.tribu === filtre.tribu)),
  );

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-display font-semibold text-foreground">{t("titre")}</h1>
        <p className="text-small text-muted-foreground">
          {t("compte", { affichees: affichees.length, total: lignes.length })}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {(autorite?.isSuperAdmin ||
          autorite?.roles.some((r) => r === "welcome" || r === "pastor")) && (
          <Link
            href="/admin/fideles/ajouter"
            className="flex min-h-button items-center rounded-button border border-border bg-card px-4 text-small font-semibold text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            {(await getTranslations("admin.welcome"))("title")}
          </Link>
        )}

        {(autorite?.isSuperAdmin ||
          autorite?.roles.some((r) => r === "welcome" || r === "pastor")) && (
          <Link
            href="/admin/fideles/inviter"
            className="flex min-h-button items-center rounded-button border border-border bg-card px-4 text-small font-semibold text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            {(await getTranslations("admin.memberInvitation"))("title")}
          </Link>
        )}
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3" role="search">
        <label className="flex min-w-60 flex-1 flex-col gap-1 text-small font-semibold text-foreground">
          {t("recherche")}
          <Input name="q" type="search" defaultValue={filtre.q} maxLength={60} />
        </label>
        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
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
        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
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

      <section className="overflow-x-auto rounded-card border border-border bg-card p-4">
        {affichees.length === 0 ? (
          <p className="p-2 text-item text-muted-foreground">{t("aucune")}</p>
        ) : (
          <table className="w-full min-w-2xl border-collapse text-left text-small">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className="px-2 py-2 font-semibold">
                  {t("colonnes.nom")}
                </th>
                <th scope="col" className="px-2 py-2 font-semibold">
                  {t("colonnes.sexe")}
                </th>
                <th scope="col" className="px-2 py-2 font-semibold">
                  {t("colonnes.appartenance")}
                </th>
                <th scope="col" className="px-2 py-2 font-semibold">
                  {t("colonnes.tribu")}
                </th>
                <th scope="col" className="px-2 py-2 font-semibold">
                  {t("colonnes.departements")}
                </th>
              </tr>
            </thead>
            <tbody>
              {affichees.map((l) => (
                <tr key={l.id} className="border-b border-border last:border-b-0">
                  <th scope="row" className="px-2 py-2.5 font-semibold text-foreground">
                    <Link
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
                  <td className="px-2 py-2.5 text-foreground">
                    {l.sexe ? t(`sexesCourts.${l.sexe as "male" | "female"}`) : t("aucun")}
                  </td>
                  <td className="px-2 py-2.5">
                    <span
                      className={`rounded-chip px-2 py-0.5 text-meta font-medium ${PASTILLE[l.statut] ?? ""}`}
                    >
                      {t(`statuts.${l.statut}`)}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-foreground">
                    {l.tribu ? (nomTribu.get(l.tribu) ?? t("aucun")) : t("aucun")}
                  </td>
                  <td className="px-2 py-2.5 text-muted-foreground">
                    {l.departements.length > 0 ? l.departements.join(", ") : t("aucun")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
