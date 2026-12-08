"use server";

import {
  leaderNominationSchema,
  principalTransferSchema,
  proposalDecisionSchema,
  roleGrantSchema,
  roleIdSchema,
  type AppRole,
} from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { getTranslations } from "next-intl/server";
import { getActiveChurchAuthority, getAdminChurches } from "../../../../lib/auth";
import { journaliserErreur } from "../../../../lib/journal";
import { prevenirDuChangement, type ChangementDeRole } from "../../../../lib/roles/avis";
import { CLE_DU_NOM_DE_ROLE } from "../../../../lib/roles/noms";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V02-14 · Les changements de rôles (décision 21). Chaque action :
//   1. valide le formulaire avec Zod (règle 4) ;
//   2. appelle UNE fonction de la base, qui décide de tout (pasteur principal pour un rôle sensible, super admin ou
//      pasteur principal pour les autres, jamais à soi-même, aal2) : l'écran ne protège rien (règle 2) ;
//   3. avertit le pasteur principal et la personne concernée (courriel) ; le changement est déjà journalisé
//      (audit_log, par les déclencheurs).
// Jamais de redirection : l'écran recharge ses données (router.refresh), voir V02-07.

export type EtatRole =
  | { etat: "pret" }
  | { etat: "fait"; message: "succes" | "succesProposition" }
  | { etat: "erreur"; erreur: "formulaire" | "refus" | "deja" | "sansPrincipal" | "technique" };

// L'erreur de la base, pour l'écran : refus de droit, doublon, ou autre chose
function erreurDeLaBase(code: string | undefined): EtatRole {
  if (code === "42501") return { etat: "erreur", erreur: "refus" };
  if (code === "23505") return { etat: "erreur", erreur: "deja" };
  return { etat: "erreur", erreur: "technique" };
}

// Lot R2 · Une proposition va au pasteur principal (décision 21) : sans lui, elle attendrait pour toujours. Le serveur la
// refuse donc avant la base (la page cache déjà le formulaire ; une page restée ouverte, ou un appel direct, arrive ici).
// Une proposition seule n'ouvre aucun accès : c'est une impasse évitée, pas une barrière de sécurité (la base décide
// toujours des droits). Lu avec la session : la RLS montre les rôles de l'église au super admin.
async function sansPasteurPrincipal(
  supabase: SessionClient,
  autorite: Awaited<ReturnType<typeof getActiveChurchAuthority>>,
): Promise<boolean> {
  if (autorite === null || autorite.isPrincipalPastor) return false;
  const { data } = await supabase
    .from("member_roles")
    .select("id")
    .eq("church_id", autorite.eglise.id)
    .eq("is_lead", true)
    .is("archived_at", null)
    .limit(1)
    .maybeSingle();
  return data === null;
}

// La personne d'une appartenance, et son église (lues avec la session : la RLS montre ce que la personne peut voir)
async function personneDeLAppartenance(supabase: SessionClient, membershipId: string) {
  const { data: appartenance } = await supabase
    .from("memberships")
    .select("person_id, church_id")
    .eq("id", membershipId)
    .maybeSingle();
  if (appartenance === null) return null;
  const [{ data: personne }, eglises] = await Promise.all([
    supabase
      .from("persons")
      .select("first_name, last_name")
      .eq("id", appartenance.person_id)
      .maybeSingle(),
    getAdminChurches(),
  ]);
  const eglise = eglises.find((e) => e.id === appartenance.church_id);
  if (personne === null || eglise === undefined) return null;
  return {
    personneId: appartenance.person_id,
    personneNom: `${personne.first_name} ${personne.last_name}`.trim(),
    egliseId: eglise.id,
    egliseNom: eglise.name,
  };
}

async function avertir(
  supabase: SessionClient,
  changement: ChangementDeRole,
  membershipId: string,
  role: AppRole,
  groupe?: string,
): Promise<void> {
  const cible = await personneDeLAppartenance(supabase, membershipId);
  if (cible === null) return;
  const t = await getTranslations("admin.roles");
  const nom = t(`nomsRoles.${CLE_DU_NOM_DE_ROLE[role]}`);
  await prevenirDuChangement(supabase, {
    changement,
    ...cible,
    role: groupe ? t("roleAvecGroupe", { role: nom, groupe }) : nom,
  });
}

export async function donnerRole(_precedent: EtatRole, formulaire: FormData): Promise<EtatRole> {
  const saisie = roleGrantSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    role: formulaire.get("role"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };

  const { error } = await supabase.rpc("grant_role", {
    p_membership: saisie.data.membershipId,
    p_role: saisie.data.role,
  });
  if (error !== null) {
    journaliserErreur("roles.attribution_refusee", error, "grant_role");
    return erreurDeLaBase(error.code);
  }
  await avertir(supabase, "attribue", saisie.data.membershipId, saisie.data.role);
  return { etat: "fait", message: "succes" };
}

export async function proposerRole(_precedent: EtatRole, formulaire: FormData): Promise<EtatRole> {
  const saisie = roleGrantSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    role: formulaire.get("role"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, autorite] = await Promise.all([getServerSupabase(), getActiveChurchAuthority()]);
  if (supabase === null) return { etat: "erreur", erreur: "technique" };
  if (await sansPasteurPrincipal(supabase, autorite))
    return { etat: "erreur", erreur: "sansPrincipal" };

  const { error } = await supabase.rpc("propose_role", {
    p_membership: saisie.data.membershipId,
    p_role: saisie.data.role,
  });
  if (error !== null) {
    journaliserErreur("roles.proposition_refusee", error, "propose_role");
    return erreurDeLaBase(error.code);
  }
  await avertir(supabase, "propose", saisie.data.membershipId, saisie.data.role);
  return { etat: "fait", message: "succesProposition" };
}

export async function retirerRole(_precedent: EtatRole, formulaire: FormData): Promise<EtatRole> {
  const id = roleIdSchema.safeParse(formulaire.get("roleId"));
  if (!id.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };

  // Lu AVANT le retrait, pour l'avis (après, le rôle archivé n'est plus le même)
  const { data: role } = await supabase
    .from("member_roles")
    .select("membership_id, role")
    .eq("id", id.data)
    .maybeSingle();
  const { error } = await supabase.rpc("revoke_role", { p_role_id: id.data });
  if (error !== null) {
    journaliserErreur("roles.retrait_refuse", error, "revoke_role");
    return erreurDeLaBase(error.code);
  }
  if (role !== null) await avertir(supabase, "retire", role.membership_id, role.role);
  return { etat: "fait", message: "succes" };
}

export async function deciderProposition(
  _precedent: EtatRole,
  formulaire: FormData,
): Promise<EtatRole> {
  const saisie = proposalDecisionSchema.safeParse({
    proposalId: formulaire.get("proposalId"),
    decision: formulaire.get("decision"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };

  const { data: proposition } = await supabase
    .from("role_proposals")
    .select("membership_id, role")
    .eq("id", saisie.data.proposalId)
    .maybeSingle();
  const confirmer = saisie.data.decision === "confirmer";
  const { error } = await supabase.rpc("decide_role_proposal", {
    p_proposal: saisie.data.proposalId,
    p_confirm: confirmer,
  });
  if (error !== null) {
    journaliserErreur("roles.decision_refusee", error, "decide_role_proposal");
    return erreurDeLaBase(error.code);
  }
  if (proposition !== null) {
    await avertir(
      supabase,
      confirmer ? "attribue" : "refuse",
      proposition.membership_id,
      proposition.role,
    );
  }
  return { etat: "fait", message: "succes" };
}

export async function transfererPasteurPrincipal(
  _precedent: EtatRole,
  formulaire: FormData,
): Promise<EtatRole> {
  const saisie = principalTransferSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    confirmation: formulaire.get("confirmation"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const supabase = await getServerSupabase();
  if (supabase === null) return { etat: "erreur", erreur: "technique" };

  const { error } = await supabase.rpc("transfer_principal_pastor", {
    p_membership: saisie.data.membershipId,
  });
  if (error !== null) {
    journaliserErreur("roles.transfert_refuse", error, "transfer_principal_pastor");
    return erreurDeLaBase(error.code);
  }
  await avertir(supabase, "transfere", saisie.data.membershipId, "pastor");
  return { etat: "fait", message: "succes" };
}

// V03-10 · Nommer le responsable d'une tribu ou d'un département. Le pasteur principal nomme ; le super admin nomme un
// responsable de département et PROPOSE un responsable de tribu (rôle sensible : il lit les notes de sa tribu). La base
// décide (grant_role, propose_role : le groupe doit exister dans l'église, et jamais soi-même).
export async function nommerResponsable(
  _precedent: EtatRole,
  formulaire: FormData,
): Promise<EtatRole> {
  const saisie = leaderNominationSchema.safeParse({
    membershipId: formulaire.get("membershipId"),
    groupe: formulaire.get("groupe"),
  });
  if (!saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [supabase, autorite] = await Promise.all([getServerSupabase(), getActiveChurchAuthority()]);
  if (supabase === null || autorite === null) return { etat: "erreur", erreur: "technique" };
  const { membershipId, type, groupId, role } = saisie.data;
  const proposer = type === "tribe" && !autorite.isPrincipalPastor;
  if (proposer && (await sansPasteurPrincipal(supabase, autorite))) {
    return { etat: "erreur", erreur: "sansPrincipal" };
  }

  const { error } = await supabase.rpc(proposer ? "propose_role" : "grant_role", {
    p_membership: membershipId,
    p_role: role,
    p_scope_type: type,
    p_scope_id: groupId,
  });
  if (error !== null) {
    journaliserErreur("roles.nomination_refusee", error, proposer ? "propose_role" : "grant_role");
    return erreurDeLaBase(error.code);
  }
  const { data: groupe } = await supabase
    .from(type === "tribe" ? "tribes" : "departments")
    .select("name")
    .eq("id", groupId)
    .maybeSingle();
  await avertir(supabase, proposer ? "propose" : "attribue", membershipId, role, groupe?.name);
  return { etat: "fait", message: proposer ? "succesProposition" : "succes" };
}
