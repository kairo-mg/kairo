import { PastoralVisits } from "../pastoral-visits";
import { PastoralNotes } from "../pastoral-notes";
import { AttendanceVisits } from "../attendance-visits";
import { usesWelcomeDirectory } from "../../../../../lib/admin/visibility";
import { WelcomeDirectory } from "../welcome-directory";
import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ageAu,
  ficheAdminSchema,
  membershipIdSchema,
  type MembershipStepKey,
  type StatusChangeReason,
} from "@kairo/core";
import { Squelette } from "@kairo/ui/components/squelette";
import { cache, Suspense } from "react";
import { getActiveChurchAuthority } from "../../../../../lib/auth";
import { getCurrentCommunity } from "../../../../../lib/community";
import { journaliserErreur } from "../../../../../lib/journal";
import { getServerSupabase } from "../../../../../lib/supabase/server";
import { FormulaireAdmin } from "../../formulaire-admin";
import { GererFoyer, ModifierFiche, RetirerDuDepartement } from "../fiche-edition";
import { MemberCard } from "../member-card";
import {
  archiverFiche,
  assignerTribu,
  noterEtape,
  officialiser,
  restaurerFiche,
  supprimerFiche,
} from "../actions";

// V03-09, V03-12 · La fiche d'un fidèle dans l'église ACTIVE (planche v1.6, écran « fiche-admin ») : identité et
// coordonnées, appartenance, consentement, tribu et départements, foyer (V03-05) ; l'accueil, le pasteur et le super admin assignent la
// tribu (la base décide : assign_tribe). La RLS décide de ce qui se lit : une fiche hors de son périmètre est introuvable.
// Cartes de la planche qui arrivent avec leurs données : « Présences » (0.4.0), « Suivi pastoral » (0.5.0) ; boutons
// « Officialiser », « Archiver » (0.5.0) ; « Modifier la fiche » et la gestion du foyer (lot H1, fiche-edition.tsx).
// Lot P6b · P6-04 · Toute la fiche en UN appel (admin_member_file, lu par un schéma Zod), une fois par requête : le titre
// de l'onglet (generateMetadata) et la page se partagent la même lecture. Avant : onze étapes et 18 appels.
// null : hors de son périmètre, inexistante, ou réponse d'une forme inattendue (la page répond 404, sans rien révéler).
type Props = { params: Promise<{ id: string }> };

const lireFiche = cache(async (id: string) => {
  if (!membershipIdSchema.safeParse(id).success) return null;
  const [supabase, autorite] = await Promise.all([getServerSupabase(), getActiveChurchAuthority()]);
  if (supabase === null || autorite === null) return null;
  const { data, error } = await supabase.rpc("admin_member_file", {
    p_church: autorite.eglise.id,
    p_membership: id,
  });
  if (error !== null) {
    journaliserErreur("admin.fiche_illisible", error, "admin_member_file");
    return null;
  }
  if (data === null) return null;
  const lu = ficheAdminSchema.safeParse(data);
  if (!lu.success) {
    journaliserErreur("admin.fiche_illisible", { code: "forme" }, "admin_member_file");
    return null;
  }
  return { autorite, fiche: lu.data, appartenance: lu.data.membership, personne: lu.data.person };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [community, t, lu] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.fideles"),
    params.then(({ id }) => lireFiche(id)),
  ]);
  return {
    title: lu
      ? t("titreFiche", {
          nom: `${lu.personne.first_name} ${lu.personne.last_name}`,
          eglise: community?.name ?? "",
        })
      : t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CARTE = "flex flex-col gap-3 rounded-card border border-card-line bg-card p-6";
const LIGNE =
  "flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-2.5 last:border-b-0";

export default async function FichePage({ params }: Props) {
  const { id } = await params;
  const authority = await getActiveChurchAuthority();
  if (authority && usesWelcomeDirectory(authority)) {
    if (!membershipIdSchema.safeParse(id).success) notFound();
    return <WelcomeDirectory church={authority.eglise} membershipId={id} />;
  }
  const lu = await lireFiche(id);
  if (lu === null) {
    // Hors de son périmètre ou inexistante : la même réponse (rien n'est révélé)
    const autorite = await getActiveChurchAuthority();
    if (autorite === null) redirect("/admin/connexion");
    notFound();
  }
  const { autorite, fiche, appartenance, personne } = lu;
  const { eglise } = autorite;
  const [t, tf, format, ta, tp, ts] = await Promise.all([
    getTranslations("admin.fideles"),
    getTranslations("admin.formulaires"),
    getFormatter(),
    getTranslations("admin.fideles.archivage"),
    getTranslations("admin.fideles.parcours"),
    getTranslations("admin.statuts.etapes"),
  ]);
  const adhesions = fiche.groups;
  const tribus = fiche.tribes;
  const departements = fiche.departments;
  // V03-05 · Le foyer : ses membres, avec un lien vers leur fiche dans cette église (la RLS filtre ce qui se lit)
  const membresFoyer = fiche.household;
  const personnesFoyer = fiche.people;
  const appartenancesFoyer = fiche.people_memberships;
  const nomDe = (personId: string) => {
    const p = personnesFoyer.find((x) => x.id === personId);
    return p ? `${p.first_name} ${p.last_name}` : null;
  };
  const parentConsentant = appartenance.consent_by_person_id
    ? nomDe(appartenance.consent_by_person_id)
    : null;

  const tribu = adhesions.find((g) => g.group_type === "tribe")?.group_id ?? null;
  const nomTribu = tribu ? tribus.find((g) => g.id === tribu)?.name : undefined;
  const nomsDepartements = adhesions
    .filter((g) => g.group_type === "department")
    .map((g) => departements.find((d) => d.id === g.group_id)?.name)
    .filter((n): n is string => Boolean(n));
  // V05-10 · Une fiche archivée se consulte (pour la restaurer) mais ne se modifie plus
  const archivee = appartenance.archived_at !== null;
  const peutAssigner =
    !archivee &&
    (autorite.isSuperAdmin || autorite.roles.some((r) => r === "welcome" || r === "pastor"));
  const peutArchiver = autorite.isSuperAdmin || autorite.roles.includes("pastor");
  const reglages = peutArchiver ? { notes_retention_years: fiche.notes_retention_years } : null;
  const nom = `${personne.first_name} ${personne.last_name}`;
  const noteAccess = fiche.note_permissions;
  const visitAccess = fiche.visit_access;
  // V05-06 · L'historique du statut (la RLS le montre à la personne, au pasteur, au super admin et aux responsables de
  // son périmètre ; pas à l'accueil, décision 25 : la carte n'apparaît alors pas)
  const historique = fiche.history;
  // V05-08, V05-09 · Le parcours vers membre, pour un nouveau venu ou une personne de l'assemblée (la base le lit
  // pour qui voit l'appartenance ; elle décide aussi qui note une étape et qui officialise)
  const parcours = fiche.path;
  const peutNoter = fiche.can_record_step;
  const etapesExigeesManquantes = parcours.some((e) => e.required && !e.done);

  const MOTIFS = {
    initial: "initial",
    registration: "registration",
    manual: "manual",
    newcomer_90_days: "newcomer90Days",
    officialisation: "officialisation",
    archive: "archive",
    restore: "restore",
    adult_18: "adult18",
  } as const satisfies Record<StatusChangeReason, string>;

  return (
    <>
      <Link
        prefetch={false}
        href="/admin/fideles"
        className="flex min-h-button items-center gap-1 self-start text-small font-semibold text-primary hover:underline"
      >
        <Icon name="chevron-left" className="size-4" />
        {t("retour")}
      </Link>
      {/* Lot D3 · Planche « fiche-admin » : le nom et son sous-titre à gauche, l'action principale à droite. Officialiser
          mène au parcours, où la base revérifie les étapes et le rôle de pasteur principal. */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-display font-medium text-foreground">{nom}</h1>
          <p className="text-small text-muted-foreground">
            {[nomTribu, ...nomsDepartements].filter(Boolean).join(" · ") || t("aucun")}
          </p>
        </div>
        {!archivee &&
          appartenance.status === "assembly" &&
          autorite.isPrincipalPastor &&
          !etapesExigeesManquantes && (
            <a
              href="#fiche-parcours"
              className="inline-flex min-h-button items-center gap-2 rounded-button bg-primary px-4 text-small font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Icon name="check" className="size-4" />
              {tp("officialiser")}
            </a>
          )}
      </div>

      {/* Lot H1 · Corriger l'identité et les coordonnées (accueil, pasteur, super admin ; la base décide) */}
      {peutAssigner && (
        <ModifierFiche eglise={eglise.id} membershipId={appartenance.id} nom={nom} />
      )}

      {archivee ? (
        <section
          aria-label={ta("restaurer")}
          className="flex flex-col gap-3 rounded-card border border-border bg-muted p-5"
        >
          <p className="text-item font-semibold text-foreground">
            {ta(personne.anonymized_at ? "anonyme" : "archivee", {
              date: format.dateTime(new Date(appartenance.archived_at ?? ""), {
                dateStyle: "long",
                timeZone: eglise.timezone,
              }),
            })}
          </p>
          {peutArchiver && !personne.anonymized_at && (
            <FormulaireAdmin
              action={restaurerFiche}
              bouton={ta("restaurer")}
              variant="outline"
              reinitialiser={false}
              messages={{
                succes: ta("restauree"),
                formulaire: tf("erreurFormulaire"),
                refus: tf("erreurRefus"),
                deja: ta("dejaActive"),
                lie: ta("archiver.role"),
                technique: tf("erreurTechnique"),
                enCours: tf("enCours"),
              }}
            >
              <input type="hidden" name="membershipId" value={appartenance.id} />
            </FormulaireAdmin>
          )}
        </section>
      ) : (
        peutArchiver && (
          <details className="group rounded-card border border-card-line bg-card">
            <summary className="flex min-h-button cursor-pointer items-center gap-2 px-5 py-3 text-small font-semibold text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <Icon name="archive" className="size-4" />
              {ta("ouvrir")}
            </summary>
            <section
              aria-labelledby="fiche-archivage"
              className="flex flex-col gap-4 border-t border-border p-5"
            >
              <h2 id="fiche-archivage" className="text-title font-semibold text-foreground">
                {ta("titre", { nom })}
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="flex flex-col gap-3 rounded-card border border-border p-4">
                  <h3 className="text-item font-bold text-foreground">{ta("archiver.titre")}</h3>
                  <p className="text-small text-muted-foreground">{ta("archiver.quand")}</p>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-small text-foreground">
                    <li>{ta("archiver.listes")}</li>
                    <li>{ta("archiver.presences")}</li>
                    <li>{ta("archiver.groupes")}</li>
                    <li>{ta("archiver.notes")}</li>
                    <li>
                      {ta("archiver.conservation", {
                        annees: reglages?.notes_retention_years ?? 5,
                      })}
                    </li>
                    <li>{ta("archiver.restaurable")}</li>
                  </ul>
                  <FormulaireAdmin
                    action={archiverFiche}
                    bouton={ta("archiver.bouton")}
                    variant="destructive"
                    reinitialiser={false}
                    messages={{
                      succes: ta("archiver.fait"),
                      formulaire: tf("erreurFormulaire"),
                      refus: tf("erreurRefus"),
                      deja: ta("dejaActive"),
                      lie: ta("archiver.role"),
                      technique: tf("erreurTechnique"),
                      enCours: tf("enCours"),
                    }}
                  >
                    <input type="hidden" name="membershipId" value={appartenance.id} />
                    <label className="flex items-start gap-3 text-small text-foreground">
                      <input
                        type="checkbox"
                        name="confirmation"
                        value="oui"
                        required
                        className="mt-0.5 size-5 shrink-0 accent-primary"
                      />
                      {ta("archiver.confirmer")}
                    </label>
                  </FormulaireAdmin>
                </div>
                <div className="flex flex-col gap-3 rounded-card border border-destructive/40 p-4">
                  <h3 className="text-item font-bold text-destructive">{ta("supprimer.titre")}</h3>
                  <p className="text-small text-muted-foreground">{ta("supprimer.quand")}</p>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-small text-foreground">
                    <li>{ta("supprimer.identite")}</li>
                    <li>{ta("supprimer.presences")}</li>
                    <li>{ta("supprimer.notes")}</li>
                    <li>{ta("supprimer.confirmationRecue")}</li>
                  </ul>
                  <p className="text-small text-muted-foreground">{ta("supprimer.garde")}</p>
                  {autorite.isSuperAdmin ? (
                    <FormulaireAdmin
                      action={supprimerFiche}
                      bouton={ta("supprimer.bouton")}
                      variant="destructive"
                      reinitialiser={false}
                      messages={{
                        succes: ta("supprimer.fait"),
                        formulaire: ta("supprimer.nom"),
                        refus: tf("erreurRefus"),
                        deja: tf("erreurTechnique"),
                        lie: ta("supprimer.bloque"),
                        technique: tf("erreurTechnique"),
                        enCours: tf("enCours"),
                      }}
                    >
                      <input type="hidden" name="membershipId" value={appartenance.id} />
                      <label className="flex items-start gap-3 text-small text-foreground">
                        <input
                          type="checkbox"
                          name="demandeEcrite"
                          value="oui"
                          required
                          className="mt-0.5 size-5 shrink-0 accent-primary"
                        />
                        {ta("supprimer.demande")}
                      </label>
                      <label className="flex flex-col gap-1.5 text-small font-semibold text-foreground">
                        {ta("supprimer.confirmation", { nom })}
                        <input
                          name="confirmation"
                          required
                          autoComplete="off"
                          className="h-button rounded-field border border-input bg-background px-3 text-item font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                    </FormulaireAdmin>
                  ) : (
                    <p className="text-small text-muted-foreground">{ta("supprimer.reserve")}</p>
                  )}
                </div>
              </div>
              <p className="flex items-start gap-2 rounded-card bg-muted p-3 text-small text-foreground">
                <Icon name="lock" className="mt-0.5 size-4 shrink-0" />
                {ta("avertissement")}
              </p>
            </section>
          </details>
        )
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="fiche-identite" className={CARTE}>
          <h2 id="fiche-identite" className="text-title font-semibold text-foreground">
            {t("identite")}
          </h2>
          <dl className="text-item">
            <div className={LIGNE}>
              <dt className="text-muted-foreground">{t("sexe")}</dt>
              <dd className="text-foreground">
                {personne.sex ? t(`sexes.${personne.sex as "male" | "female"}`) : t("nonRenseigne")}
              </dd>
            </div>
            <div className={LIGNE}>
              <dt className="text-muted-foreground">{t("appartenance")}</dt>
              <dd className="text-right text-foreground">
                {t("appartenanceEglise", {
                  statut: t(`statuts.${appartenance.status}`),
                  eglise: eglise.name,
                })}
              </dd>
            </div>
            <div className={LIGNE}>
              <dt className="text-muted-foreground">{t("telephone")}</dt>
              <dd className="text-foreground">{personne.phone ?? t("nonRenseigne")}</dd>
            </div>
            <div className={LIGNE}>
              <dt className="text-muted-foreground">{t("courriel")}</dt>
              <dd className="break-all text-foreground">{personne.email ?? t("nonRenseigne")}</dd>
            </div>
            <div className={LIGNE}>
              <dt className="text-muted-foreground">{t("consentement")}</dt>
              <dd className="text-foreground">
                {appartenance.consent_at && parentConsentant
                  ? t("consentementParent", {
                      parent: parentConsentant,
                      date: format.dateTime(new Date(appartenance.consent_at), {
                        dateStyle: "long",
                        timeZone: eglise.timezone,
                      }),
                    })
                  : appartenance.consent_at
                    ? t("consentementDonne", {
                        date: format.dateTime(new Date(appartenance.consent_at), {
                          dateStyle: "long",
                          timeZone: eglise.timezone,
                        }),
                      })
                    : t("consentementAbsent")}
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="fiche-groupes" className={CARTE}>
          <h2 id="fiche-groupes" className="text-title font-semibold text-foreground">
            {t("groupes")}
          </h2>
          <dl className="text-item">
            <div className={LIGNE}>
              <dt className="text-muted-foreground">{t("tribu")}</dt>
              <dd className="text-foreground">{nomTribu ?? t("aucun")}</dd>
            </div>
            <div className={LIGNE}>
              <dt className="text-muted-foreground">{t("departements")}</dt>
              <dd className="text-right text-foreground">
                {nomsDepartements.length > 0 ? nomsDepartements.join(", ") : t("aucun")}
              </dd>
            </div>
          </dl>
          {peutAssigner && (
            <FormulaireAdmin
              action={assignerTribu}
              bouton={t("assigner")}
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
              <input type="hidden" name="membershipId" value={appartenance.id} />
              <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
                {t("tribu")}
                <select
                  name="tribu"
                  defaultValue={tribu ?? "aucune"}
                  className="h-button rounded-field border border-input bg-background px-3 text-item font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {tribus.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  <option value="aucune">{t("sansTribu")}</option>
                </select>
              </label>
              <p className="text-small text-muted-foreground">{t("assignerAide")}</p>
            </FormulaireAdmin>
          )}
          {/* Lot H2 · Retirer d'un département (pasteur, super admin ; la base accepte aussi son responsable) */}
          {!archivee && (autorite.isSuperAdmin || autorite.roles.includes("pastor")) && (
            <RetirerDuDepartement
              membershipId={appartenance.id}
              departements={adhesions
                .filter((g) => g.group_type === "department")
                .map((g) => ({
                  id: g.group_id,
                  name: departements.find((d) => d.id === g.group_id)?.name ?? "",
                }))
                .filter((d) => d.name !== "")}
            />
          )}
        </section>

        <section aria-labelledby="fiche-foyer" className={CARTE}>
          <h2 id="fiche-foyer" className="text-title font-semibold text-foreground">
            {t("foyer")}
          </h2>
          {membresFoyer.length === 0 ? (
            <p className="text-item text-muted-foreground">{t("foyerAucun")}</p>
          ) : (
            <ul className="text-item">
              {membresFoyer.map((m) => {
                const p = personnesFoyer.find((x) => x.id === m.person_id);
                if (p === undefined) return null;
                const lien = appartenancesFoyer.find((a) => a.person_id === m.person_id);
                const estCetteFiche = m.person_id === appartenance.person_id;
                const details = [
                  t(`relations.${m.relation as "responsible" | "child"}`),
                  p.birth_date && m.relation === "child"
                    ? t("age", { age: ageAu(p.birth_date, new Date()) })
                    : null,
                  estCetteFiche ? t("cetteFiche") : null,
                ].filter(Boolean);
                return (
                  <li key={m.person_id} className={LIGNE}>
                    {lien && !estCetteFiche ? (
                      <Link
                        prefetch={false}
                        href={`/admin/fideles/${lien.id}`}
                        className="flex min-h-button items-center font-semibold text-primary hover:underline"
                      >
                        {p.first_name} {p.last_name}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground">
                        {p.first_name} {p.last_name}
                      </span>
                    )}
                    <span className="text-muted-foreground">{details.join(" · ")}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {/* Lot H1 · Créer le foyer, y ajouter ou en retirer un enfant, le dissoudre */}
          {peutAssigner && (
            <GererFoyer
              eglise={eglise.id}
              membershipId={appartenance.id}
              personId={appartenance.person_id}
              nom={nom}
            />
          )}
        </section>
        {noteAccess?.can_read && (
          <PastoralNotes
            membershipId={appartenance.id}
            canHold={autorite.isPrincipalPastor}
            canWrite={noteAccess.can_write}
            timezone={eglise.timezone}
          />
        )}
        {visitAccess && <PastoralVisits membershipId={appartenance.id} canWrite />}
        {/* Lot P6b · Les présences lisent la base à part : la fiche s'affiche sans les attendre. Leur squelette est muet
            (aria-hidden, sans rôle « status ») : la page est déjà là, seul un bloc secondaire arrive, et un second
            message d'état brouillerait celui d'une action (« Fiche restaurée. ») pour un lecteur d'écran */}
        <Suspense
          fallback={
            <div aria-hidden="true" className={CARTE}>
              <Squelette className="h-6 w-40 rounded-chip" />
              <Squelette className="h-24 w-full" />
            </div>
          }
        >
          <AttendanceVisits churchId={eglise.id} membershipId={appartenance.id} />
        </Suspense>
        {peutAssigner && !archivee && (
          <MemberCard membershipId={appartenance.id} name={nom} church={eglise.name} />
        )}
        {parcours.length > 0 && (
          <section aria-labelledby="fiche-parcours" className={CARTE}>
            <h2 id="fiche-parcours" className="text-title font-semibold text-foreground">
              {tp("titre")}
            </h2>
            <ul className="text-item">
              {parcours.map((e) => {
                const cle = e.step_key as MembershipStepKey;
                const nomEtape = ts(`${cle}.nom`);
                return (
                  <li key={cle} className={LIGNE}>
                    <span className="flex flex-col">
                      <span className="font-semibold text-foreground">{nomEtape}</span>
                      <span className="text-meta text-muted-foreground">
                        {tp("etat", {
                          exigence: e.required ? tp("exigee") : tp("facultative"),
                          avancement: e.done
                            ? e.completed_on
                              ? tp("franchie", {
                                  date: format.dateTime(new Date(`${e.completed_on}T12:00:00Z`), {
                                    dateStyle: "long",
                                    timeZone: "UTC",
                                  }),
                                })
                              : tp("franchieTribu")
                            : tp("aFaire"),
                        })}
                      </span>
                    </span>
                    {peutNoter && cle !== "tribe" && (
                      <FormulaireAdmin
                        action={noterEtape}
                        bouton={e.done ? tp("retirer") : tp("noter")}
                        boutonNom={
                          e.done
                            ? tp("retirerNom", { etape: nomEtape })
                            : tp("noterNom", { etape: nomEtape })
                        }
                        variant="outline"
                        enLigne
                        reinitialiser={false}
                        messages={{
                          succes: tp("note"),
                          formulaire: tf("erreurFormulaire"),
                          refus: tf("erreurRefus"),
                          deja: tf("erreurTechnique"),
                          lie: tf("erreurTechnique"),
                          technique: tf("erreurTechnique"),
                          enCours: tf("enCours"),
                        }}
                      >
                        <input type="hidden" name="membershipId" value={appartenance.id} />
                        <input type="hidden" name="etape" value={cle} />
                        <input type="hidden" name="franchie" value={e.done ? "non" : "oui"} />
                      </FormulaireAdmin>
                    )}
                  </li>
                );
              })}
            </ul>
            {appartenance.status === "assembly" &&
              (autorite.isPrincipalPastor ? (
                etapesExigeesManquantes ? (
                  <p className="text-small text-muted-foreground">{tp("manque")}</p>
                ) : (
                  <FormulaireAdmin
                    action={officialiser}
                    bouton={tp("officialiser")}
                    reinitialiser={false}
                    messages={{
                      succes: tp("officialise"),
                      formulaire: tp("manque"),
                      refus: tf("erreurRefus"),
                      deja: tf("erreurTechnique"),
                      lie: tf("erreurTechnique"),
                      technique: tf("erreurTechnique"),
                      enCours: tf("enCours"),
                    }}
                  >
                    <input type="hidden" name="membershipId" value={appartenance.id} />
                  </FormulaireAdmin>
                )
              ) : (
                <p className="text-small text-muted-foreground">{tp("reserve")}</p>
              ))}
          </section>
        )}
        {historique.length > 0 && (
          <section aria-labelledby="fiche-historique" className={CARTE}>
            <h2 id="fiche-historique" className="text-title font-semibold text-foreground">
              {t("historique.titre")}
            </h2>
            <ul className="text-item">
              {historique.map((h) => (
                <li key={h.id} className={LIGNE}>
                  <span className="font-semibold text-foreground">
                    {h.old_status
                      ? t("historique.ligne", {
                          ancien: t(`statuts.${h.old_status}`),
                          nouveau: t(`statuts.${h.new_status}`),
                        })
                      : t("historique.arrivee", { nouveau: t(`statuts.${h.new_status}`) })}
                  </span>
                  <span className="text-muted-foreground">
                    {t("historique.detail", {
                      motif: t(`historique.motifs.${MOTIFS[h.reason as StatusChangeReason]}`),
                      date: format.dateTime(new Date(h.changed_at), {
                        dateStyle: "long",
                        timeZone: eglise.timezone,
                      }),
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
