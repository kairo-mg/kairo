"use client";

import { Switch } from "@kairo/ui/components/switch";
import { useOptimistic, useState, useTransition } from "react";
import { changerAvertissementDirect } from "../moi/reglages/actions";

// Lot D2 · « M'avertir au début du culte » (planche « direct ») : l'interrupteur change tout de suite (useOptimistic),
// la base enregistre la préférence « live » (la même que dans les réglages). Si elle refuse, il revient et le dit.
export function AvertirDirect({
  churchId,
  actif,
  libelles,
}: {
  churchId: string;
  actif: boolean;
  libelles: { titre: string; detail: string; erreur: string };
}) {
  const [valeur, setValeur] = useState(actif);
  const [affiche, changer] = useOptimistic(valeur);
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState(false);

  function basculer(live: boolean) {
    demarrer(async () => {
      changer(live);
      const resultat = await changerAvertissementDirect({ churchId, live });
      setErreur(!resultat.ok);
      if (resultat.ok) setValeur(live);
    });
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-card border border-card-line bg-card">
      <label className="flex min-h-14 items-center gap-3 px-4 py-2.5">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-item font-semibold text-foreground">{libelles.titre}</span>
          <span className="text-meta text-muted-foreground">{libelles.detail}</span>
        </span>
        <Switch
          checked={affiche}
          disabled={enCours}
          aria-busy={enCours}
          onChange={(evenement) => basculer(evenement.currentTarget.checked)}
        />
      </label>
      {erreur && !enCours && (
        <p role="status" className="px-4 pb-3 text-meta text-destructive">
          {libelles.erreur}
        </p>
      )}
    </div>
  );
}
