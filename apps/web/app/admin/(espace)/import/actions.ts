"use server";

import {
  IMPORT_MAX_LIGNES,
  fichierImportSchema,
  simulerImport,
  type RapportImport,
} from "@kairo/core";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { lireExcel } from "../../../../lib/import/lire-excel";
import { journaliser } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V08-13 · La SIMULATION de l'import des membres (cahier 9) : le super admin dépose le fichier Excel de l'église ; le
// serveur le lit, valide chaque ligne (Zod, packages/core) et rend le rapport : prêtes, rejetées et pourquoi. RIEN n'est
// écrit en base (l'import réel, avec l'accord des personnes, arrive en 1.0.0, V10-03). Le fichier n'est pas gardé, et
// jamais un nom ni une adresse ne va au journal (seulement les comptes).
export type EtatImport =
  | { etat: "pret" }
  | { etat: "erreur"; erreur: "refus" | "fichier" | "illisible" | "technique" }
  | {
      etat: "fait";
      rapport: Omit<RapportImport, "valides" | "rejetees"> & {
        valides: number;
        rejetees: RapportImport["rejetees"];
        rejeteesTotal: number;
      };
    };

export async function simulerImportMembres(
  _precedent: EtatImport,
  formulaire: FormData,
): Promise<EtatImport> {
  const fichier = fichierImportSchema.safeParse(formulaire.get("fichier"));
  if (!fichier.success) return { etat: "erreur", erreur: "fichier" };
  const [acces, supabase] = await Promise.all([verifierAccesAdmin(), getServerSupabase()]);
  if (!acces.ok || supabase === null || !acces.eglise.isSuperAdmin)
    return { etat: "erreur", erreur: "refus" };
  const feuille = await lireExcel(await fichier.data.arrayBuffer(), IMPORT_MAX_LIGNES);
  if (feuille === null) return { etat: "erreur", erreur: "illisible" };
  const [{ data: tribus, error: e1 }, { data: personnes, error: e2 }] = await Promise.all([
    supabase.from("tribes").select("name").eq("church_id", acces.eglise.id).is("archived_at", null),
    supabase.from("persons").select("email").not("email", "is", null),
  ]);
  if (e1 !== null || e2 !== null) return { etat: "erreur", erreur: "technique" };
  const rapport = simulerImport(feuille.titres, feuille.lignes, {
    tribus: (tribus ?? []).map((t) => t.name),
    courrielsExistants: (personnes ?? []).flatMap((p) => (p.email ? [p.email] : [])),
  });
  journaliser("import.simulation", {
    code: "ok",
    message: `lignes=${rapport.total} pretes=${rapport.valides.length} rejetees=${rapport.rejetees.length}`,
  });
  return {
    etat: "fait",
    rapport: {
      ...rapport,
      valides: rapport.valides.length,
      // Les 200 premières lignes rejetées suffisent pour corriger le fichier
      rejetees: rapport.rejetees.slice(0, 200),
      rejeteesTotal: rapport.rejetees.length,
    },
  };
}
