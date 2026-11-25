"use client";

import { Icon } from "@kairo/ui/components/icon";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import type { EtatAction } from "../lib/admin/etat-action";
import { enregistrer, retirerEnregistre } from "./moi/actions";

// V06-25 · « Enregistrer » un verset, un message ou un programme, pour le retrouver dans « Moi › Enregistrés ».
// Le même bouton retire l'élément s'il est déjà enregistré (aria-pressed). La page est relue après le changement.
type Props = {
  churchId: string;
  cible:
    | { kind: "verse"; verseDay: number }
    | { kind: "message"; messageId: string }
    | { kind: "service"; serviceId: string };
  enregistreId: string | null;
  libelles: { enregistrer: string; enregistre: string; erreur: string };
  // Sur une carte sombre (le verset) : texte clair
  surFonce?: boolean;
};

export function BoutonEnregistrer({
  churchId,
  cible,
  enregistreId,
  libelles,
  surFonce = false,
}: Props) {
  const router = useRouter();
  const action = enregistreId === null ? enregistrer : retirerEnregistre;
  const [etat, envoyer, enCours] = useActionState(action, { etat: "pret" } as EtatAction);
  useEffect(() => {
    if (etat.etat === "fait") router.refresh();
  }, [etat, router]);
  const enregistre = enregistreId !== null;

  return (
    <form action={envoyer} className="inline-flex items-center gap-2">
      {enregistre ? (
        <input type="hidden" name="id" value={enregistreId} />
      ) : (
        <>
          <input type="hidden" name="churchId" value={churchId} />
          <input type="hidden" name="kind" value={cible.kind} />
          {cible.kind === "verse" && <input type="hidden" name="verseDay" value={cible.verseDay} />}
          {cible.kind === "message" && (
            <input type="hidden" name="messageId" value={cible.messageId} />
          )}
          {cible.kind === "service" && (
            <input type="hidden" name="serviceId" value={cible.serviceId} />
          )}
        </>
      )}
      <button
        type="submit"
        aria-pressed={enregistre}
        disabled={enCours}
        className={`inline-flex min-h-button items-center gap-1.5 rounded-full px-3 text-small font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 ${
          surFonce ? "text-brand-foreground" : "text-primary"
        }`}
      >
        <Icon name={enregistre ? "bookmark-filled" : "bookmark"} className="size-5" />
        {enregistre ? libelles.enregistre : libelles.enregistrer}
      </button>
      {etat.etat === "erreur" && (
        <span
          role="status"
          className={`text-meta ${surFonce ? "text-brand-foreground" : "text-destructive"}`}
        >
          {libelles.erreur}
        </span>
      )}
    </form>
  );
}
