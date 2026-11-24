import type { DbClient } from "@kairo/db";
import { courrielAnnonce } from "../courriels/annonce";
import { sendEmails } from "../email";
import { journaliser, journaliserErreur } from "../journal";

// V06-07 · La file des courriels d'un message (décision 13) : par lots, jusqu'à ce qu'elle soit vide ou que le temps
// soit écoulé. La base choisit chaque lot (claim_message_emails : verrou « skip locked », consentement relu au moment de
// l'envoi) et note le résultat de chaque courriel (finish_message_emails : trois essais au plus). Deux traitements en
// même temps ne prennent jamais le même courriel ; un courriel parti n'est jamais repris.
// SERVEUR SEULEMENT : reçoit le client de la clé secrète (seul rôle qui peut prendre un lot, règle 3).
export const TAILLE_LOT = 50;
const DUREE_MAX_MS = 45_000;

export async function traiterFileCourriels(
  admin: DbClient,
  messageId: string,
  origine: string,
  options: { dureeMaxMs?: number; envoyer?: typeof sendEmails } = {},
): Promise<{ envoyes: number; echecs: number }> {
  const fin = Date.now() + (options.dureeMaxMs ?? DUREE_MAX_MS);
  const envoyer = options.envoyer ?? sendEmails;
  let envoyes = 0;
  let echecs = 0;
  while (Date.now() < fin) {
    const { data: lot, error } = await admin.rpc("claim_message_emails", {
      p_message: messageId,
      p_limit: TAILLE_LOT,
    });
    if (error !== null) {
      journaliserErreur("messages.file_refusee", error, "claim_message_emails");
      break;
    }
    if (lot.length === 0) break;
    const courriels = await Promise.all(
      lot.map((l) =>
        courrielAnnonce({
          origine,
          email: l.email,
          prenom: l.first_name,
          eglise: l.church_name,
          langue: l.default_locale,
          titre: l.title,
          texte: l.body,
          jeton: l.unsubscribe_token,
        }),
      ),
    );
    let resultats: boolean[];
    try {
      resultats = await envoyer(courriels);
    } catch (erreur) {
      // Configuration invalide : le lot repart dans la file (il sera repris), on s'arrête là
      journaliserErreur(
        "messages.envoi_impossible",
        { message: erreur instanceof Error ? erreur.message : undefined },
        "sendEmails",
      );
      await admin.rpc("finish_message_emails", {
        p_sent: [],
        p_failed: lot.map((l) => l.recipient_id),
      });
      echecs += lot.length;
      break;
    }
    const partis = lot.filter((_, i) => resultats[i] === true).map((l) => l.recipient_id);
    const rates = lot.filter((_, i) => resultats[i] !== true).map((l) => l.recipient_id);
    const { error: erreurFin } = await admin.rpc("finish_message_emails", {
      p_sent: partis,
      p_failed: rates,
    });
    if (erreurFin !== null)
      journaliserErreur("messages.file_non_notee", erreurFin, "finish_message_emails");
    envoyes += partis.length;
    echecs += rates.length;
    // Un lot entièrement refusé : on laisse la file pour plus tard au lieu d'insister
    if (partis.length === 0) break;
  }
  journaliser("messages.file_traitee", {
    code: "ok",
    message: `envoyes=${envoyes} echecs=${echecs}`,
  });
  return { envoyes, echecs };
}
