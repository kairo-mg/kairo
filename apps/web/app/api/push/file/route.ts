import { createHash, timingSafeEqual } from "node:crypto";
import { journaliser, journaliserException } from "../../../../lib/journal";
import { traiterFilePush } from "../../../../lib/push/file";
import { CELLULE_FILE_PUSH } from "../../../../lib/push/lancer";
import { createAdminClient } from "../../../../lib/supabase/admin";

// V06-18 · Le réveil de la file des notifications poussées : la base l'appelle toutes les deux minutes (pg_cron et
// pg_net, private.request_push_queue) quand il reste quelque chose à envoyer, par exemple à 7 h, à la fin des heures
// calmes. Elle n'est pas servie par le proxy (proxy.ts) : la base l'appelle à une adresse qui n'est celle d'aucune
// communauté.
// Garde-fou : le secret partagé PUSH_QUEUE_SECRET (le même que « push_queue_secret » dans le coffre de la base), comparé
// en temps constant ; sans secret configuré, tout est refusé (fermé par défaut). La route ne reçoit aucune donnée : elle
// ne fait que vider la file, ce que la base a déjà décidé.
export const maxDuration = 60;

function secretValable(entete: string | null): boolean {
  const attendu = process.env.PUSH_QUEUE_SECRET ?? "";
  if (attendu.length < 32 || entete === null || !entete.startsWith("Bearer ")) return false;
  // Deux empreintes de même longueur : la durée de la comparaison ne dépend pas d'un préfixe juste
  const recu = createHash("sha256").update(entete.slice("Bearer ".length)).digest();
  return timingSafeEqual(recu, createHash("sha256").update(attendu).digest());
}

export async function POST(request: Request) {
  if (!secretValable(request.headers.get("authorization"))) {
    journaliser("push.reveil_refuse", "secret");
    return new Response(null, { status: 401 });
  }
  try {
    // Une seule cellule au pilote (CELLULE_FILE_PUSH) ; à boucler sur les cellules en 2027
    const resultat = await traiterFilePush(createAdminClient(CELLULE_FILE_PUSH));
    return Response.json(resultat);
  } catch (erreur) {
    journaliserException("push.reveil_impossible", erreur, "traiterFilePush");
    return new Response(null, { status: 500 });
  }
}
