import { Icon } from "@kairo/ui/components/icon";
import Link from "next/link";
import type { ReactNode } from "react";

// Lot B (audit de l'app fidèle) · L'en-tête de TOUS les écrans secondaires du fidèle, comme une application native :
// le rond de retour à gauche, le titre de l'écran centré, une action facultative à droite (sinon une place vide de la
// même taille, pour que le titre reste au centre). Les cinq onglets du bas gardent leur grand titre, sans retour.
// Le retour mène à l'écran parent (une adresse fixe) : sur l'application installée, il n'y a pas de bouton « Précédent »
// du navigateur, et un retour prévisible vaut mieux qu'un historique qui peut sortir de l'application.

// Le rond des en-têtes (retour, engrenage de « Moi », action) : 44 px, la même bordure partout
export const ROND_EN_TETE =
  "flex size-button shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

type Props = {
  titre: string;
  retour: { href: string; libelle: string };
  // Un écran qui a déjà son propre <h1> (le titre d'un message) : le titre de l'en-tête n'est alors qu'un repère
  titreEstH1?: boolean;
  action?: ReactNode;
};

export function EnTeteEcran({ titre, retour, titreEstH1 = true, action }: Props) {
  const Titre = titreEstH1 ? "h1" : "p";
  return (
    <header className="flex items-center gap-2 pt-3">
      <Link href={retour.href} aria-label={retour.libelle} className={ROND_EN_TETE}>
        <Icon name="chevron-left" className="size-5.5" />
      </Link>
      <Titre className="min-w-0 flex-1 truncate text-center text-title font-bold text-foreground">
        {titre}
      </Titre>
      {action ?? <span aria-hidden="true" className="size-button shrink-0" />}
    </header>
  );
}
