"use client";

import { Icon } from "@kairo/ui/components/icon";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { enregistrer, retirerEnregistre } from "./moi/actions";

// V06-25 · « Enregistrer » un verset, un message ou un programme, pour le retrouver dans « Moi › Enregistrés ».
// Le même bouton retire l'élément s'il est déjà enregistré (aria-pressed). La page est relue après le changement.
// Lot F · Le bouton change TOUT DE SUITE (useOptimistic), avant la réponse du serveur ; si la base refuse, il revient à
// son état et le dit. Un second toucher pendant l'envoi est ignoré.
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
  // Lot D1/D2 · L'icône seule, comme les actions du verset sur la planche ; le libellé reste le nom du bouton
  iconeSeule?: boolean;
};

export function BoutonEnregistrer({
  churchId,
  cible,
  enregistreId,
  libelles,
  surFonce = false,
  iconeSeule = false,
}: Props) {
  const router = useRouter();
  const enregistre = enregistreId !== null;
  const [affiche, changer] = useOptimistic(enregistre);
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState(false);
  function basculer(formulaire: FormData) {
    if (enCours) return;
    demarrer(async () => {
      changer(!enregistre);
      const action = enregistre ? retirerEnregistre : enregistrer;
      const resultat = await action({ etat: "pret" }, formulaire);
      setErreur(resultat.etat === "erreur");
      if (resultat.etat === "fait") router.refresh();
    });
  }

  return (
    <form action={basculer} className="inline-flex items-center gap-2">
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
        aria-pressed={affiche}
        aria-busy={enCours}
        aria-label={iconeSeule ? (affiche ? libelles.enregistre : libelles.enregistrer) : undefined}
        className={`inline-flex min-h-button items-center rounded-full text-small font-semibold transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95 motion-reduce:transition-none ${
          iconeSeule ? "size-button justify-center" : "gap-1.5 px-3"
        } ${surFonce ? "text-brand-foreground focus-visible:ring-brand-foreground" : "text-primary focus-visible:ring-ring"}`}
      >
        <Icon
          name={affiche ? "bookmark-filled" : "bookmark"}
          className={iconeSeule ? "size-5.5" : "size-5"}
        />
        {!iconeSeule && (affiche ? libelles.enregistre : libelles.enregistrer)}
      </button>
      {erreur && !enCours && (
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
