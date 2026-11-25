"use server";

import {
  messageAudienceFormSchema,
  messageIdSchema,
  messageSendSchema,
  originFromHost,
} from "@kairo/core";
import { headers } from "next/headers";
import { after } from "next/server";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliserErreur } from "../../../../lib/journal";
import { traiterFileCourriels } from "../../../../lib/messages/file-courriels";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { lancerFilePush } from "../../../../lib/push/lancer";

// V06-06, V06-07 · « Messages et annonces » (planche « annonces »). Tout passe par la base :
//   - le compteur et l'envoi appellent LA MÊME fonction de calcul des destinataires (message_audience) ;
//   - la base décide qui peut écrire à quel public (module Annonces, session active, aal2, pasteur ou super admin pour
//     tous, responsable pour SON groupe) ;
//   - après l'envoi, la file des courriels part en arrière-plan (after) avec la clé secrète, qui ne sert qu'à prendre
//     les lots de CE message et à noter leur état (claim_message_emails, finish_message_emails).

export type EtatCompteur =
  | { etat: "pret" }
  | { etat: "compte"; total: number; parApplication: number; parCourriel: number }
  | { etat: "erreur"; erreur: "formulaire" | "refus" | "technique" };

export type EtatEnvoi =
  | { etat: "pret" }
  | { etat: "envoye"; total: number }
  | { etat: "erreur"; erreur: "formulaire" | "refus" | "technique" };

function audienceDuFormulaire(formulaire: FormData) {
  return messageAudienceFormSchema.safeParse({
    groupe: formulaire.get("groupe"),
    statut: formulaire.get("statut") ?? undefined,
    sexe: formulaire.get("sexe") ?? undefined,
    age: formulaire.get("age") ?? undefined,
  });
}

function erreurDeLaBase(code: string | undefined) {
  if (code === "42501") return "refus" as const;
  if (code === "23514" || code === "23505") return "formulaire" as const;
  return "technique" as const;
}

export async function compterDestinataires(formulaire: FormData): Promise<EtatCompteur> {
  const audience = audienceDuFormulaire(formulaire);
  if (!audience.success) return { etat: "erreur", erreur: "formulaire" };
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null) return { etat: "erreur", erreur: "refus" };
  const { data, error } = await supabase.rpc("message_audience_count", {
    p_church: acces.eglise.id,
    p_audience: audience.data,
  });
  if (error !== null) {
    if (error.code !== "42501")
      journaliserErreur("messages.compteur", error, "message_audience_count");
    return { etat: "erreur", erreur: erreurDeLaBase(error.code) };
  }
  const ligne = data[0];
  return {
    etat: "compte",
    total: ligne?.total ?? 0,
    parApplication: ligne?.by_app ?? 0,
    parCourriel: ligne?.by_email ?? 0,
  };
}

// La file des courriels d'un message, après la réponse (la personne n'attend pas les envois) ; et celle des notifications
// poussées sur les téléphones (V06-18)
async function lancerLaFile(messageId: string) {
  lancerFilePush();
  // La file des courriels part de la cellule de LA communauté de la requête (décision 24), jamais d'une région écrite ici
  const [community, entetes] = await Promise.all([getCurrentCommunity(), headers()]);
  const origine = originFromHost(entetes.get("host"));
  if (origine === null || community === null) return;
  const cellule = community.cell;
  after(async () => {
    try {
      await traiterFileCourriels(createAdminClient(cellule), messageId, origine);
    } catch (erreur) {
      journaliserErreur(
        "messages.file_impossible",
        { message: erreur instanceof Error ? erreur.message : undefined },
        "traiterFileCourriels",
      );
    }
  });
}

export async function envoyerMessage(
  _precedent: EtatEnvoi,
  formulaire: FormData,
): Promise<EtatEnvoi> {
  const audience = audienceDuFormulaire(formulaire);
  const saisie = messageSendSchema.safeParse({
    id: formulaire.get("id"),
    titre: formulaire.get("titre"),
    texte: formulaire.get("texte"),
    accueil: formulaire.get("accueil") ?? undefined,
  });
  if (!audience.success || !saisie.success) return { etat: "erreur", erreur: "formulaire" };
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null) return { etat: "erreur", erreur: "refus" };
  const { data, error } = await supabase.rpc("send_message", {
    p_id: saisie.data.id,
    p_church: acces.eglise.id,
    p_title: saisie.data.titre,
    p_body: saisie.data.texte,
    p_audience: audience.data,
    p_show_on_home: saisie.data.accueil,
  });
  if (error !== null) {
    if (error.code !== "42501") journaliserErreur("messages.envoi_refuse", error, "send_message");
    return { etat: "erreur", erreur: erreurDeLaBase(error.code) };
  }
  await lancerLaFile(saisie.data.id);
  return { etat: "envoye", total: data };
}

// « Reprendre les envois » : seulement pour un message de l'auteur connecté (lu par my_sent_messages, sa session)
export async function reprendreEnvois(formulaire: FormData): Promise<void> {
  const id = messageIdSchema.safeParse(formulaire.get("messageId"));
  if (!id.success) return;
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null) return;
  const { data, error } = await supabase.rpc("my_sent_messages", { p_church: acces.eglise.id });
  if (error !== null || !data.some((m) => m.id === id.data && m.emails_pending > 0)) return;
  await lancerLaFile(id.data);
}
