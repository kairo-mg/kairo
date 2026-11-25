import { after } from "next/server";
import { journaliserErreur } from "../journal";
import { createAdminClient } from "../supabase/admin";
import { traiterFilePush } from "./file";

// La cellule dont on vide la file des notifications. Une seule cellule au pilote ; à boucler sur les cellules en 2027
// (ni la base qui réveille la file, ni une action qui la lance pour plusieurs églises n'a une seule communauté).
export const CELLULE_FILE_PUSH = "ca-central";

// V06-18 · Après une action qui crée des notifications (un message envoyé, « On est en direct »), la file part tout de
// suite, après la réponse : la personne n'attend pas les envois, et les fidèles n'attendent pas le réveil de la base.
// SERVEUR SEULEMENT (clé secrète, règle 3).
export function lancerFilePush(): void {
  after(async () => {
    try {
      await traiterFilePush(createAdminClient(CELLULE_FILE_PUSH));
    } catch (erreur) {
      journaliserErreur(
        "push.file_impossible",
        { message: erreur instanceof Error ? erreur.message : undefined },
        "traiterFilePush",
      );
    }
  });
}
