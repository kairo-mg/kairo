// V06-18 · La configuration des notifications Web Push : la paire de clés VAPID (la signature de l'application auprès des
// services de notifications d'Apple, Google et Mozilla) et le contact demandé par ces services.
// Absente ou incomplète : les notifications poussées sont éteintes (le centre de notifications marche toujours).
// SERVEUR SEULEMENT pour la clé privée (règle 3). La clé publique, elle, est donnée au navigateur pour s'abonner.
type Env = Record<string, string | undefined>;

export type ConfigurationPush = { publique: string; privee: string; sujet: string };

const CLE_PUBLIQUE = /^[A-Za-z0-9_-]{86,88}$/;
const CLE_PRIVEE = /^[A-Za-z0-9_-]{42,44}$/;
const SUJET = /^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/;

export function configurationPush(env: Env = process.env): ConfigurationPush | null {
  const publique = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privee = env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const sujet = env.VAPID_SUBJECT?.trim() ?? "";
  if (!CLE_PUBLIQUE.test(publique) || !CLE_PRIVEE.test(privee) || !SUJET.test(sujet)) return null;
  return { publique, privee, sujet };
}
