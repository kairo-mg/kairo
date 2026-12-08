import { abonnementExpire } from "@kairo/core";
import type { DbClient } from "@kairo/db";
import { resolveLocale } from "@kairo/i18n";
import { createFormatter } from "next-intl";
import { getTranslations } from "next-intl/server";
import webpush from "web-push";
import { journaliser, journaliserErreur } from "../journal";
import { configurationPush, type ConfigurationPush } from "./config";
import { contenuPush, type LignePush } from "./contenu";

// V06-18 · La file des notifications poussées (décision 7) : par lots, jusqu'à ce qu'elle soit vide ou que le temps soit
// écoulé. La base choisit chaque lot (claim_push_deliveries : préférences, heures calmes, verrou « skip locked ») et note
// le résultat (finish_push_deliveries : trois essais au plus ; un appareil expiré, 404 ou 410, est supprimé).
// Une notification est « partie » dès qu'un de ses appareils l'a acceptée.
// SERVEUR SEULEMENT : reçoit le client de la clé secrète (seul rôle qui peut prendre un lot, règle 3).
export const TAILLE_LOT_PUSH = 50;
const DUREE_MAX_MS = 45_000;

type Appareil = { endpoint: string; p256dh: string; auth: string };
export type EnvoyerPush = (
  appareil: Appareil,
  charge: string,
  options: { ttl: number; urgence: "normal" | "high"; configuration: ConfigurationPush },
) => Promise<{ statut: number }>;

// L'envoi réel : chiffrement du contenu pour l'appareil (RFC 8291) et signature VAPID (RFC 8292), par web-push
export const envoyerAvecWebPush: EnvoyerPush = async (appareil, charge, options) => {
  try {
    const reponse = await webpush.sendNotification(
      { endpoint: appareil.endpoint, keys: { p256dh: appareil.p256dh, auth: appareil.auth } },
      charge,
      {
        vapidDetails: {
          subject: options.configuration.sujet,
          publicKey: options.configuration.publique,
          privateKey: options.configuration.privee,
        },
        TTL: options.ttl,
        urgency: options.urgence,
        timeout: 10_000,
      },
    );
    return { statut: reponse.statusCode };
  } catch (erreur) {
    // WebPushError porte le code HTTP du service ; une panne réseau n'en a pas
    const statut =
      typeof erreur === "object" && erreur !== null && "statusCode" in erreur
        ? Number((erreur as { statusCode: unknown }).statusCode)
        : 0;
    return { statut };
  }
};

function appareils(valeur: unknown): Appareil[] {
  if (!Array.isArray(valeur)) return [];
  return valeur.filter(
    (a): a is Appareil =>
      typeof a === "object" &&
      a !== null &&
      typeof (a as Appareil).endpoint === "string" &&
      typeof (a as Appareil).p256dh === "string" &&
      typeof (a as Appareil).auth === "string",
  );
}

async function contenu(ligne: LignePush) {
  const locale = resolveLocale(ligne.locale ?? undefined);
  const t = await getTranslations({ locale, namespace: "fidele.notifications" });
  const format = createFormatter({ locale });
  return contenuPush(ligne, (cle, valeurs) => t(cle as never, valeurs as never), {
    list: (v) => format.list(v),
    // Une date civile (sans heure) : lue en UTC pour ne jamais glisser d'un jour
    jour: (date) =>
      format.dateTime(new Date(`${date}T00:00:00Z`), {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }),
  });
}

export async function traiterFilePush(
  admin: DbClient,
  options: {
    dureeMaxMs?: number;
    envoyer?: EnvoyerPush;
    configuration?: ConfigurationPush | null;
  } = {},
): Promise<{ parties: number; echecs: number; expires: number }> {
  const configuration =
    options.configuration === undefined ? configurationPush() : options.configuration;
  if (configuration === null) {
    journaliser("push.eteint", { code: "config", message: "clés VAPID absentes" });
    return { parties: 0, echecs: 0, expires: 0 };
  }
  const envoyer = options.envoyer ?? envoyerAvecWebPush;
  const fin = Date.now() + (options.dureeMaxMs ?? DUREE_MAX_MS);
  let parties = 0;
  let echecs = 0;
  let expires = 0;
  while (Date.now() < fin) {
    const { data: lot, error } = await admin.rpc("claim_push_deliveries", {
      p_limit: TAILLE_LOT_PUSH,
    });
    if (error !== null) {
      journaliserErreur("push.file_refusee", error, "claim_push_deliveries");
      break;
    }
    if (lot.length === 0) break;
    const reussies: string[] = [];
    const ratees: string[] = [];
    const perimes: string[] = [];
    await Promise.all(
      lot.map(async (ligne) => {
        const charge = JSON.stringify(await contenu(ligne));
        const direct = ligne.kind === "live";
        const avis = ligne.kind === "access_notice" || ligne.kind === "role_notice";
        const resultats = await Promise.all(
          appareils(ligne.subscriptions).map(async (appareil) => ({
            appareil,
            ...(await envoyer(appareil, charge, {
              // Le direct n'a plus de sens après 3 heures ; le reste attend l'appareil un jour au plus
              ttl: direct ? 3 * 3600 : 24 * 3600,
              urgence: direct || avis ? "high" : "normal",
              configuration,
            })),
          })),
        );
        for (const r of resultats) {
          if (abonnementExpire(r.statut)) perimes.push(r.appareil.endpoint);
        }
        if (resultats.some((r) => r.statut >= 200 && r.statut < 300))
          reussies.push(ligne.notification_id);
        else ratees.push(ligne.notification_id);
      }),
    );
    const { error: erreurFin } = await admin.rpc("finish_push_deliveries", {
      p_sent: reussies,
      p_failed: ratees,
      p_expired_endpoints: perimes,
    });
    if (erreurFin !== null)
      journaliserErreur("push.file_non_notee", erreurFin, "finish_push_deliveries");
    parties += reussies.length;
    echecs += ratees.length;
    expires += perimes.length;
    // Un lot entièrement refusé : on laisse la file pour plus tard au lieu d'insister
    if (reussies.length === 0) break;
  }
  journaliser("push.file_traitee", {
    code: "ok",
    message: `parties=${parties} echecs=${echecs} expires=${expires}`,
  });
  return { parties, echecs, expires };
}
