import { getControlPlane } from "@kairo/core";
import { journaliser, journaliserException } from "../../../lib/journal";

// Lot P5 · P5-01 · La santé de l'application : une adresse qu'un service de surveillance (ou une tâche planifiée)
// appelle toutes les cinq minutes. Elle garde chaude une instance du serveur et la connexion au plan de contrôle, et
// dit si la base répond.
//  - Aucune donnée : la réponse est { "etat": "ok" } (200) ou { "etat": "indisponible" } (503), rien d'autre.
//  - Lecture minimale : la fonction publique get_community_theme (celle du proxy, permise à anon) pour un domaine qui
//    n'existe pas (.invalid, réservé : RFC 6761) : la base répond, ne trouve rien, ne rend rien.
//  - Elle n'est pas servie par le proxy (proxy.ts) : un service de surveillance l'appelle à une adresse qui n'est celle
//    d'aucune communauté (par exemple celle de Vercel).
//  - Jamais gardée en cache, jamais indexée.
export const dynamic = "force-dynamic";

const ENTETES = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const DOMAINE_INEXISTANT = "sante.invalid";

export async function GET() {
  let ok = false;
  try {
    const { error } = await getControlPlane().rpc("get_community_theme", {
      p_host: DOMAINE_INEXISTANT,
    });
    ok = error === null;
    if (!ok) journaliser("sante.base_en_erreur", error?.code ?? "inconnu");
  } catch (erreur) {
    journaliserException("sante.base_injoignable", erreur, "get_community_theme");
  }
  return Response.json(
    { etat: ok ? "ok" : "indisponible" },
    { status: ok ? 200 : 503, headers: ENTETES },
  );
}
