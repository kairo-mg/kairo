"use client";

import { useEffect, useState } from "react";
import { qrDeLEntree, type QrEntree } from "./actions";

// V03-01 · Le QR de l'entrée, renouvelé à CHAQUE changement de fenêtre de 30 secondes (le serveur dit quand), et non à
// intervalle fixe. Une demande qui échoue garde l'image précédente, qui reste valable jusqu'à une minute ; on réessaie
// 5 secondes plus tard.
type Props = {
  initial: Extract<QrEntree, { etat: "pret" }>;
  alt: string;
  aide: string;
  serviceId?: string;
};

export function QrTournant({ initial, alt, aide, serviceId }: Props) {
  const [qr, setQr] = useState(initial);

  useEffect(() => {
    let annule = false;
    let minuterie: ReturnType<typeof setTimeout>;
    const programmer = (dansMs: number) => {
      minuterie = setTimeout(async () => {
        const suivant = await qrDeLEntree(serviceId).catch(() => null);
        if (annule) return;
        if (suivant?.etat === "pret") {
          setQr(suivant);
          programmer(suivant.prochainDansMs + 250);
        } else {
          programmer(5_000);
        }
      }, dansMs);
    };
    programmer(initial.prochainDansMs + 250);
    return () => {
      annule = true;
      clearTimeout(minuterie);
    };
  }, [initial, serviceId]);

  return (
    <figure className="flex flex-col items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- une image SVG dessinée par le serveur (adresse data:) */}
      <img
        src={qr.image}
        alt={alt}
        width={360}
        height={360}
        className="size-80 rounded-card bg-white p-2 sm:size-96"
      />
      <figcaption className="text-small text-muted-foreground">{aide}</figcaption>
    </figure>
  );
}
