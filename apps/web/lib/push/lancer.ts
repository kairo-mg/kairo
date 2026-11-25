import { after } from "next/server";
import { journaliserErreur } from "../journal";
import { createAdminClient } from "../supabase/admin";
import { traiterFilePush } from "./file";

// V06-18 · Après une action qui crée des notifications (un message envoyé, « On est en direct »), la file part tout de
// suite, après la réponse : la personne n'attend pas les envois, et les fidèles n'attendent pas le réveil de la base.
// SERVEUR SEULEMENT (clé secrète, règle 3).
export function lancerFilePush(): void {
  after(async () => {
    try {
      await traiterFilePush(createAdminClient("ca-central"));
    } catch (erreur) {
      journaliserErreur(
        "push.file_impossible",
        { message: erreur instanceof Error ? erreur.message : undefined },
        "traiterFilePush",
      );
    }
  });
}
