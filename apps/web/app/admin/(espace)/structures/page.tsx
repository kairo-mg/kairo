import {
  DEPARTMENT_ICONS,
  iconeDuDepartement,
  type DepartmentIcon,
  type GroupType,
} from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { archiverGroupe, changerPresentation, creerGroupe, renommerGroupe } from "./actions";

// V03-10 · Tribus et départements de l'église ACTIVE (planche v1.6, écran « structures ») : chaque groupe avec son
// responsable et son nombre de membres ; renommer, archiver (avec confirmation) ; ajouter.
// Écart voulu avec la planche : pas de champ « Responsable » dans « Nouvelle tribu ». Nommer un responsable de tribu
// est réservé au pasteur principal (décision 21) : la nomination passe par l'écran « Rôles ».
// La base décide de tout (create_group, rename_group, archive_group) ; les données viennent de la session (RLS).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.structures");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CARTE = "flex flex-col gap-3 rounded-card border border-card-line bg-card p-5";

type Groupe = {
  id: string;
  name: string;
  responsable: string | null;
  membres: number;
  // Socle de la planche : l'icône d'un département, le lien WhatsApp d'une tribu
  icon: string | null;
  whatsapp: string | null;
};

export default async function StructuresPage() {
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) redirect("/admin/connexion");
  const { eglise } = autorite;
  const [t, tf, ta] = await Promise.all([
    getTranslations("admin.structures"),
    getTranslations("admin.formulaires"),
    getTranslations("admin.structures.archives"),
  ]);
  if (!autorite.isSuperAdmin && !autorite.isPrincipalPastor) {
    return (
      <>
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <section className={CARTE}>
          <p className="text-item text-muted-foreground">{t("reserve")}</p>
        </section>
      </>
    );
  }

  const [
    { data: tribus },
    { data: departements },
    { data: adhesions },
    { data: responsables },
    { data: liensWhatsapp },
  ] = await Promise.all([
    supabase
      .from("tribes")
      .select("id, name")
      .eq("church_id", eglise.id)
      .is("archived_at", null)
      .order("name"),
    supabase
      .from("departments")
      .select("id, name, icon")
      .eq("church_id", eglise.id)
      .is("archived_at", null)
      .order("name"),
    supabase
      .from("group_members")
      .select("group_id")
      .eq("church_id", eglise.id)
      .eq("status", "active"),
    supabase
      .from("member_roles")
      .select("scope_id, membership_id")
      .eq("church_id", eglise.id)
      .in("role", ["tribe_leader", "dept_leader"])
      .is("archived_at", null),
    // Les liens WhatsApp des tribus (RLS : l'administration de l'église les lit)
    supabase.from("tribe_links").select("tribe_id, whatsapp_url").eq("church_id", eglise.id),
  ]);
  // Les noms des responsables : leur appartenance, puis leur fiche (la RLS montre celles de l'église)
  const appartenances = (responsables ?? []).map((r) => r.membership_id);
  const { data: liens } = await supabase
    .from("memberships")
    .select("id, person_id")
    .in("id", appartenances);
  const { data: fiches } = await supabase
    .from("persons")
    .select("id, first_name, last_name")
    .in(
      "id",
      (liens ?? []).map((l) => l.person_id),
    );
  const nomParPersonne = new Map(
    (fiches ?? []).map((f) => [f.id, `${f.first_name} ${f.last_name}`.trim()] as const),
  );
  const personneParAppartenance = new Map((liens ?? []).map((l) => [l.id, l.person_id] as const));
  const responsableDe = new Map(
    (responsables ?? []).map(
      (r) =>
        [
          r.scope_id ?? "",
          nomParPersonne.get(personneParAppartenance.get(r.membership_id) ?? "") ?? null,
        ] as const,
    ),
  );
  const membresDe = (id: string) => (adhesions ?? []).filter((a) => a.group_id === id).length;
  const whatsappDe = new Map(
    (liensWhatsapp ?? []).map((l) => [l.tribe_id, l.whatsapp_url] as const),
  );
  const enGroupes = (
    lignes: { id: string; name: string; icon?: string | null }[] | null,
  ): Groupe[] =>
    (lignes ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      responsable: responsableDe.get(g.id) ?? null,
      membres: membresDe(g.id),
      icon: g.icon ?? null,
      whatsapp: whatsappDe.get(g.id) ?? null,
    }));

  const messages = (succes: string) => ({
    succes,
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurDeja"),
    lie: tf("erreurLie"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  });

  const carte = (type: GroupType, titre: string, nouveau: string, groupes: Groupe[]) => (
    <section aria-labelledby={`groupes-${type}`} className={CARTE}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`groupes-${type}`} className="text-title font-semibold text-foreground">
          {titre}
        </h2>
        <span className="text-meta text-muted-foreground">
          {t("actifs", { nombre: groupes.length })}
        </span>
      </div>
      {groupes.length === 0 ? (
        <p className="text-small text-muted-foreground">{t("aucun")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {groupes.map((g) => (
            <li key={g.id} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-auto flex min-w-0 flex-1 flex-col gap-0.5 max-sm:basis-full">
                  <span className="text-item font-semibold text-foreground">{g.name}</span>
                  <span className="text-small text-muted-foreground">
                    {g.responsable
                      ? t("resp", { nom: g.responsable, membres: g.membres })
                      : t("sansResp", { membres: g.membres })}
                  </span>
                </div>
                {/* Un panneau ouvert passe sous la ligne, sur toute la largeur */}
                <div className="contents">
                  <details className="group/renommer open:order-last open:w-full">
                    <summary
                      aria-label={t("renommerNom", { nom: g.name })}
                      data-touche="contour"
                      className="flex h-button w-fit cursor-pointer list-none items-center gap-1.5 rounded-button border border-border bg-card px-3 text-small font-medium text-foreground hover:bg-muted"
                    >
                      <Icon name="edit" className="size-4" />
                      {t("renommer")}
                    </summary>
                    <div className="mt-2">
                      <FormulaireAdmin
                        action={renommerGroupe}
                        bouton={t("enregistrer")}
                        reinitialiser={false}
                        messages={messages(t("succes"))}
                        enLigne
                      >
                        <input type="hidden" name="type" value={type} />
                        <input type="hidden" name="groupId" value={g.id} />
                        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
                          {t("champNom")}
                          <Input name="name" defaultValue={g.name} required maxLength={80} />
                        </label>
                      </FormulaireAdmin>
                    </div>
                  </details>
                  {/* Socle de la planche : l'icône d'un département, le lien WhatsApp d'une tribu */}
                  <details>
                    <summary
                      aria-label={
                        type === "department"
                          ? t("iconeNom", { nom: g.name })
                          : t("whatsappNom", { nom: g.name })
                      }
                      title={type === "department" ? t("icone") : t("whatsapp")}
                      data-touche="contour"
                      className="flex size-button cursor-pointer list-none items-center justify-center rounded-button border border-border bg-card text-small font-medium text-foreground hover:bg-muted"
                    >
                      <Icon
                        name={
                          type === "department"
                            ? iconeDuDepartement(g.name, g.icon as DepartmentIcon | null)
                            : "chat"
                        }
                        className="size-4"
                      />
                    </summary>
                    <div className="mt-2">
                      <FormulaireAdmin
                        action={changerPresentation}
                        bouton={t("enregistrer")}
                        reinitialiser={false}
                        messages={messages(t("succes"))}
                        enLigne
                      >
                        <input type="hidden" name="type" value={type} />
                        <input type="hidden" name="groupId" value={g.id} />
                        {type === "department" ? (
                          <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
                            {t("champIcone")}
                            <select
                              name="icon"
                              defaultValue={g.icon ?? ""}
                              className="h-button rounded-field border border-input bg-background px-2 text-small text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                              <option value="">{t("iconeAucune")}</option>
                              {DEPARTMENT_ICONS.map((i) => (
                                <option key={i} value={i}>
                                  {t(`icones.${i}`)}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : (
                          <label className="flex min-w-64 flex-col gap-1 text-small font-semibold text-foreground">
                            {t("champWhatsapp")}
                            <Input
                              name="whatsapp"
                              type="url"
                              inputMode="url"
                              defaultValue={g.whatsapp ?? ""}
                              placeholder={t("exempleWhatsapp")}
                              maxLength={80}
                            />
                          </label>
                        )}
                      </FormulaireAdmin>
                    </div>
                  </details>
                  <details>
                    <summary
                      aria-label={t("archiverNom", { nom: g.name })}
                      data-touche="danger"
                      className="flex h-button w-fit cursor-pointer list-none items-center gap-1.5 rounded-button border border-destructive/40 bg-card px-3 text-small font-medium text-destructive hover:bg-destructive/10"
                    >
                      <Icon name="archive" className="size-4" />
                      {t("archiver")}
                    </summary>
                    <div className="mt-2 flex max-w-xs flex-col gap-2">
                      <p className="text-small text-muted-foreground">{t("texteArchivage")}</p>
                      <FormulaireAdmin
                        action={archiverGroupe}
                        bouton={t("confirmerArchivage")}
                        boutonNom={t("confirmerArchivageNom", { nom: g.name })}
                        messages={messages(t("succes"))}
                        variant="destructive"
                      >
                        <input type="hidden" name="type" value={type} />
                        <input type="hidden" name="groupId" value={g.id} />
                      </FormulaireAdmin>
                    </div>
                  </details>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2.5 rounded-xl bg-background p-3">
        <h3 className="text-item font-semibold text-foreground">{nouveau}</h3>
        <FormulaireAdmin
          action={creerGroupe}
          bouton={t("ajouter")}
          icone="plus"
          messages={messages(t("succes"))}
          enLigne
        >
          <input type="hidden" name="type" value={type} />
          <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-meta font-medium text-foreground">
            {t("champNom")}
            <Input name="name" required maxLength={80} />
          </label>
        </FormulaireAdmin>
      </div>
    </section>
  );

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <p className="text-copy text-muted-foreground">{t("texte")}</p>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {carte("tribe", t("tribus"), t("nouvelleTribu"), enGroupes(tribus))}
        {carte("department", t("departements"), t("nouveauDepartement"), enGroupes(departements))}
      </div>
      <p className="text-small text-muted-foreground">{t("responsables")}</p>
      {/* Lot H2 · Les groupes archivés se restaurent sur leur propre page (archives/) */}
      <Link
        prefetch={false}
        href="/admin/structures/archives"
        className="inline-flex min-h-button items-center self-start text-small font-semibold text-primary underline"
      >
        {ta("lien")}
      </Link>
    </>
  );
}
