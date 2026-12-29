import { canRevokeRole, manageableRoles, type AppRole } from "@kairo/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority, getCurrentPerson } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { CLE_DU_NOM_DE_ROLE } from "../../../../lib/roles/noms";
import { getServerSupabase } from "../../../../lib/supabase/server";
import {
  deciderProposition,
  donnerRole,
  nommerResponsable,
  proposerRole,
  retirerRole,
  transfererPasteurPrincipal,
} from "./actions";
import { FormulaireRole } from "./formulaire-role";

// V02-14 · Les rôles de l'église ACTIVE (décision 21) : qui a quel rôle, donner, retirer, proposer, décider, transférer
// le rôle de pasteur principal. La page ne montre que les boutons utiles à la personne (manageableRoles,
// canRevokeRole) ; la BASE décide de chaque changement (grant_role, revoke_role, propose_role…), écran ou pas.
// Les données viennent de la session de la personne : la RLS montre au super admin et au pasteur leur église.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.roles");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CHAMP = "flex flex-col gap-1.5 text-small font-semibold text-foreground";
const LISTE =
  "h-button rounded-field border border-input bg-background px-3 text-item font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
const CARTE = "flex flex-col gap-3 rounded-card border border-card-line bg-card p-5";
const TITRE = "text-title font-semibold text-foreground";

type Membre = {
  membershipId: string;
  personId: string;
  nom: string;
  roles: { id: string; role: AppRole; isLead: boolean; groupe: string | null }[];
};

export default async function RolesPage() {
  const [autorite, personne, supabase] = await Promise.all([
    getActiveChurchAuthority(),
    getCurrentPerson(),
    getServerSupabase(),
  ]);
  if (autorite === null || personne === null || supabase === null) redirect("/admin/connexion");
  const { eglise } = autorite;
  const [t, tf] = await Promise.all([
    getTranslations("admin.roles"),
    getTranslations("admin.formulaires"),
  ]);
  const nomDuRole = (role: AppRole) => t(`nomsRoles.${CLE_DU_NOM_DE_ROLE[role]}`);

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
    { data: appartenances },
    { data: roles },
    { data: propositions },
    { data: tribus },
    { data: departements },
  ] = await Promise.all([
    supabase
      .from("memberships")
      .select("id, person_id")
      .eq("church_id", eglise.id)
      .is("archived_at", null),
    supabase
      .from("member_roles")
      .select("id, membership_id, role, is_lead, scope_id")
      .eq("church_id", eglise.id)
      .is("archived_at", null),
    supabase
      .from("role_proposals")
      .select("id, membership_id, role, scope_id")
      .eq("church_id", eglise.id)
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    // V03-10 : les groupes, pour nommer leurs responsables et afficher le périmètre des rôles
    supabase
      .from("tribes")
      .select("id, name")
      .eq("church_id", eglise.id)
      .is("archived_at", null)
      .order("name"),
    supabase
      .from("departments")
      .select("id, name")
      .eq("church_id", eglise.id)
      .is("archived_at", null)
      .order("name"),
  ]);
  const nomDuGroupe = new Map(
    [...(tribus ?? []), ...(departements ?? [])].map((g) => [g.id, g.name] as const),
  );
  const libelle = (role: AppRole, scopeId: string | null) => {
    const groupe = scopeId ? nomDuGroupe.get(scopeId) : undefined;
    return groupe ? t("roleAvecGroupe", { role: nomDuRole(role), groupe }) : nomDuRole(role);
  };
  const { data: fiches } = await supabase
    .from("persons")
    .select("id, first_name, last_name")
    .in(
      "id",
      (appartenances ?? []).map((a) => a.person_id),
    );

  const noms = new Map(
    (fiches ?? []).map((f) => [f.id, `${f.first_name} ${f.last_name}`.trim()] as const),
  );
  const membres: Membre[] = (appartenances ?? [])
    .map((a) => ({
      membershipId: a.id,
      personId: a.person_id,
      nom: noms.get(a.person_id) ?? "",
      roles: (roles ?? [])
        .filter((r) => r.membership_id === a.id)
        .map((r) => ({
          id: r.id,
          role: r.role,
          isLead: r.is_lead,
          groupe: r.scope_id,
        })),
    }))
    .filter((m) => m.nom !== "")
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const parAppartenance = new Map(membres.map((m) => [m.membershipId, m] as const));
  const avecRole = membres.filter((m) => m.roles.length > 0);
  // Jamais soi-même dans les choix : la base le refuserait de toute façon
  const autres = membres.filter((m) => m.personId !== personne.id);
  const { grant, propose } = manageableRoles(autorite);
  // Lot R2 · Sans pasteur principal, une proposition n'arriverait à personne (décision 21) : on le dit, on cache le
  // formulaire, et le serveur la refuse aussi (actions.ts). Lu dans les rôles déjà chargés, sans autre appel.
  const sansPrincipal = !(roles ?? []).some((r) => r.is_lead);
  const proposerPossible = propose.length > 0 && !sansPrincipal;
  // Un responsable de tribu nommé par le super admin est une proposition : sans pasteur principal, pas de tribu
  const tribusNommables = autorite.isPrincipalPastor || !sansPrincipal ? (tribus ?? []) : [];

  const choixPersonne = (id: string) => (
    <label htmlFor={id} className={CHAMP}>
      {t("champPersonne")}
      <select id={id} name="membershipId" required defaultValue="" className={LISTE}>
        <option value="" disabled>
          {t("choisirPersonne")}
        </option>
        {autres.map((m) => (
          <option key={m.membershipId} value={m.membershipId}>
            {m.nom}
          </option>
        ))}
      </select>
    </label>
  );
  const choixRole = (id: string, liste: AppRole[]) => (
    <label htmlFor={id} className={CHAMP}>
      {t("champRole")}
      <select id={id} name="role" required defaultValue="" className={LISTE}>
        <option value="" disabled>
          {t("choisirRole")}
        </option>
        {liste.map((role) => (
          <option key={role} value={role}>
            {nomDuRole(role)}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <p className="text-copy text-muted-foreground">{t("texte")}</p>
      </div>

      {sansPrincipal && (
        <section
          aria-labelledby="roles-sans-principal"
          className="flex flex-col gap-2 rounded-card border border-warning bg-warning/10 p-5"
        >
          <h2 id="roles-sans-principal" className={TITRE}>
            {t("sansPrincipalTitre")}
          </h2>
          <p className="text-small leading-normal text-foreground">{t("sansPrincipalTexte")}</p>
        </section>
      )}

      <section aria-labelledby="roles-liste" className={CARTE}>
        <h2 id="roles-liste" className={TITRE}>
          {t("titreListe")}
        </h2>
        {avecRole.length === 0 ? (
          <p className="text-small text-muted-foreground">{t("aucun")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {avecRole.map((m) => (
              <li key={m.membershipId} className="flex flex-col gap-2 py-3">
                <span className="text-item font-semibold text-foreground">{m.nom}</span>
                <ul className="flex flex-col gap-2">
                  {m.roles.map((r) => (
                    <li key={r.id} className="flex min-h-button items-center justify-between gap-3">
                      <span className="rounded-tag bg-surface-muted/40 px-2 py-1 text-small font-medium text-foreground">
                        {libelle(r.role, r.groupe)}
                        {r.isLead ? ` · ${t("principal")}` : ""}
                      </span>
                      {canRevokeRole(
                        {
                          role: r.role,
                          isLead: r.isLead,
                          ownedBySelf: m.personId === personne.id,
                        },
                        autorite,
                      ) && (
                        <FormulaireRole
                          action={retirerRole}
                          bouton={t("retirer")}
                          boutonNom={t("retirerNom", {
                            role: libelle(r.role, r.groupe),
                            nom: m.nom,
                          })}
                          confirmation={{
                            bouton: tf("confirmerRetrait"),
                            boutonNom: tf("confirmerNom", {
                              action: t("retirerNom", {
                                role: libelle(r.role, r.groupe),
                                nom: m.nom,
                              }),
                            }),
                            annuler: tf("annuler"),
                          }}
                          variant="outline"
                          enLigne
                        >
                          <input type="hidden" name="roleId" value={r.id} />
                        </FormulaireRole>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      {grant.length > 0 && (
        <section aria-labelledby="roles-donner" className={CARTE}>
          <h2 id="roles-donner" className={TITRE}>
            {t("titreDonner")}
          </h2>
          <FormulaireRole action={donnerRole} bouton={t("boutonDonner")}>
            {choixPersonne("donner-personne")}
            {choixRole("donner-role", grant)}
          </FormulaireRole>
        </section>
      )}

      {proposerPossible && (
        <section aria-labelledby="roles-proposer" className={CARTE}>
          <h2 id="roles-proposer" className={TITRE}>
            {t("titreProposer")}
          </h2>
          <p className="text-small leading-normal text-muted-foreground">{t("texteProposer")}</p>
          <FormulaireRole action={proposerRole} bouton={t("boutonProposer")}>
            {choixPersonne("proposer-personne")}
            {choixRole("proposer-role", propose)}
          </FormulaireRole>
        </section>
      )}

      {tribusNommables.length + (departements ?? []).length > 0 && (
        <section aria-labelledby="roles-responsable" className={CARTE}>
          <h2 id="roles-responsable" className={TITRE}>
            {t("titreResponsable")}
          </h2>
          <p className="text-small leading-normal text-muted-foreground">{t("texteResponsable")}</p>
          <FormulaireRole action={nommerResponsable} bouton={t("boutonNommer")}>
            {choixPersonne("responsable-personne")}
            <label htmlFor="responsable-groupe" className={CHAMP}>
              {t("champGroupe")}
              <select
                id="responsable-groupe"
                name="groupe"
                required
                defaultValue=""
                className={LISTE}
              >
                <option value="" disabled>
                  {t("choisirGroupe")}
                </option>
                {tribusNommables.length > 0 && (
                  <optgroup label={t("groupesTribus")}>
                    {tribusNommables.map((g) => (
                      <option key={g.id} value={`tribe:${g.id}`}>
                        {g.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {(departements ?? []).length > 0 && (
                  <optgroup label={t("groupesDepartements")}>
                    {(departements ?? []).map((g) => (
                      <option key={g.id} value={`department:${g.id}`}>
                        {g.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
          </FormulaireRole>
        </section>
      )}

      <section aria-labelledby="roles-propositions" className={CARTE}>
        <h2 id="roles-propositions" className={TITRE}>
          {t("titrePropositions")}
        </h2>
        {(propositions ?? []).length === 0 ? (
          <p className="text-small text-muted-foreground">{t("aucuneProposition")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {(propositions ?? []).map((p) => {
              const valeurs = {
                role: libelle(p.role, p.scope_id),
                nom: parAppartenance.get(p.membership_id)?.nom ?? "",
              };
              return (
                <li
                  key={p.id}
                  className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between"
                >
                  <span className="text-item text-foreground">{t("proposition", valeurs)}</span>
                  {autorite.isPrincipalPastor ? (
                    <span className="flex flex-wrap gap-2">
                      <FormulaireRole
                        action={deciderProposition}
                        bouton={t("confirmer")}
                        boutonNom={t("confirmerNom", valeurs)}
                        enLigne
                      >
                        <input type="hidden" name="proposalId" value={p.id} />
                        <input type="hidden" name="decision" value="confirmer" />
                      </FormulaireRole>
                      <FormulaireRole
                        action={deciderProposition}
                        bouton={t("refuser")}
                        boutonNom={t("refuserNom", valeurs)}
                        confirmation={{
                          bouton: tf("confirmerRefus"),
                          boutonNom: tf("confirmerNom", { action: t("refuserNom", valeurs) }),
                          annuler: tf("annuler"),
                        }}
                        variant="outline"
                        enLigne
                      >
                        <input type="hidden" name="proposalId" value={p.id} />
                        <input type="hidden" name="decision" value="refuser" />
                      </FormulaireRole>
                    </span>
                  ) : (
                    <span className="text-small text-muted-foreground">{t("attente")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {autorite.isPrincipalPastor && (
        <section aria-labelledby="roles-transfert" className={CARTE}>
          <h2 id="roles-transfert" className={TITRE}>
            {t("titreTransfert")}
          </h2>
          <p className="text-small leading-normal text-muted-foreground">{t("texteTransfert")}</p>
          <FormulaireRole
            action={transfererPasteurPrincipal}
            bouton={t("boutonTransfert")}
            variant="destructive"
          >
            {choixPersonne("transfert-personne")}
            <label
              htmlFor="transfert-confirmation"
              className="flex min-h-button items-center gap-3 text-small text-foreground"
            >
              <input
                id="transfert-confirmation"
                type="checkbox"
                name="confirmation"
                value="oui"
                required
                className="size-5 accent-primary"
              />
              {t("confirmationTransfert")}
            </label>
          </FormulaireRole>
        </section>
      )}
    </>
  );
}
