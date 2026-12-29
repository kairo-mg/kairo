"use client";

import { Icon } from "@kairo/ui/components/icon";
import { cn } from "@kairo/ui/lib/utils";
import { useTranslations } from "next-intl";
import { useState } from "react";

// V06-13 · « Partager » (le direct, un programme) : le menu de partage du téléphone (Web Share : WhatsApp, Facebook,
// Messages…), sinon une copie dans le presse-papiers. Décision 18 : rien ne sort sans le geste de la personne, aucun
// compte à connecter, aucune API de réseau social. Le texte vient du serveur.
export function BoutonPartager({
  texte,
  url,
  libelle,
  avecTexte = false,
  className,
  touche,
}: {
  texte: string;
  url?: string;
  libelle: string;
  avecTexte?: boolean;
  className?: string;
  // v1.7 · le rebord « touche » (globals.css) quand le bouton a un fond : « tonal », « contour »...
  touche?: string;
}) {
  const t = useTranslations("fidele.partage");
  const [etat, setEtat] = useState<"copie" | "erreur" | null>(null);
  async function partager() {
    setEtat(null);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share(url ? { text: texte, url } : { text: texte });
        return;
      }
      await navigator.clipboard.writeText(url ? `${texte} ${url}` : texte);
      setEtat("copie");
    } catch (erreur) {
      // La personne a fermé le menu de partage : ce n'est pas une erreur
      if (erreur instanceof Error && erreur.name === "AbortError") return;
      setEtat("erreur");
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={() => void partager()}
        aria-label={avecTexte ? undefined : libelle}
        data-touche={touche}
        className={cn(
          "inline-flex min-h-button min-w-11 items-center justify-center gap-2 rounded-button font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
      >
        <Icon name="share" aria-hidden="true" className="size-4.5" />
        {avecTexte && libelle}
      </button>
      {etat && (
        <p role="status" className="w-full text-small">
          {t(etat)}
        </p>
      )}
    </>
  );
}
