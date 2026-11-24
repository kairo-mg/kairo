"use client";

import { Icon } from "@kairo/ui/components/icon";
import { useTranslations } from "next-intl";
import { useState } from "react";

// V06-03 · « Partager » le verset du jour : le menu de partage du téléphone (Web Share), sinon une copie dans le
// presse-papiers. Le texte partagé vient du serveur (la base), jamais saisi ici.
export function PartagerVerset({ texte, reference }: { texte: string; reference: string }) {
  const t = useTranslations("fidele.accueil.verset");
  const [etat, setEtat] = useState<"copie" | "erreur" | null>(null);
  async function partager() {
    const contenu = t("texteAPartager", { texte, reference });
    setEtat(null);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text: contenu });
        return;
      }
      await navigator.clipboard.writeText(contenu);
      setEtat("copie");
    } catch (erreur) {
      // La personne a fermé le menu de partage : ce n'est pas une erreur
      if (erreur instanceof Error && erreur.name === "AbortError") return;
      setEtat("erreur");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-brand-foreground/15 pt-1.5">
      <button
        type="button"
        onClick={() => void partager()}
        aria-label={t("partager")}
        className="flex size-button items-center justify-center rounded-button text-brand-foreground focus-visible:ring-2 focus-visible:ring-brand-foreground focus-visible:outline-none"
      >
        <Icon name="share" className="size-5.5" />
      </button>
      {etat && (
        <p role="status" className="text-small text-brand-foreground">
          {t(etat)}
        </p>
      )}
    </div>
  );
}
