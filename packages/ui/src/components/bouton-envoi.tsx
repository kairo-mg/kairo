"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Icon, type IconName } from "./icon";

// Le bouton d'envoi d'un formulaire, le même partout (fidèle et administration) :
//   - pendant l'envoi, il est désactivé et dit « Un instant… » (on ne l'envoie pas deux fois) ;
//   - pour une action qu'on ne défait pas d'un geste (refuser, retirer), un premier clic le remplace par « Confirmer »
//     et « Annuler » ; le second envoie, Échap ou « Annuler » reviennent en arrière. Le focus suit, pour le clavier.
// Les textes arrivent de l'application (règle 14 : aucun texte ici).
export type Confirmation = {
  bouton: string;
  // Le nom complet pour les lecteurs d'écran, quand plusieurs boutons se ressemblent (« Confirmer le refus : Marie »)
  boutonNom?: string;
  annuler: string;
};

type Props = {
  bouton: string;
  boutonNom?: string;
  enCours: boolean;
  texteEnCours: string;
  variant?: "default" | "outline" | "destructive" | "live";
  className?: string;
  // Une icône devant le texte (« + Ajouter »), comme sur la planche
  icone?: IconName;
  confirmation?: Confirmation;
};

export function BoutonEnvoi({
  bouton,
  boutonNom,
  enCours,
  texteEnCours,
  variant = "default",
  className,
  icone,
  confirmation,
}: Props) {
  const [aConfirmer, setAConfirmer] = useState(false);
  const confirmer = useRef<HTMLButtonElement>(null);
  const premier = useRef<HTMLButtonElement>(null);
  const etaitEnCours = useRef(false);

  // Après l'envoi (fait ou refusé), on revient au bouton de départ
  useEffect(() => {
    if (etaitEnCours.current && !enCours) setAConfirmer(false);
    etaitEnCours.current = enCours;
  }, [enCours]);

  if (confirmation === undefined) {
    return (
      <Button
        type="submit"
        variant={variant}
        disabled={enCours}
        aria-busy={enCours}
        aria-label={boutonNom}
        className={className}
      >
        {!enCours && icone !== undefined && <Icon name={icone} className="size-4.5" />}
        {enCours ? texteEnCours : bouton}
      </Button>
    );
  }

  if (!aConfirmer) {
    return (
      <Button
        ref={premier}
        type="button"
        variant={variant}
        aria-label={boutonNom}
        className={className}
        onClick={() => {
          setAConfirmer(true);
          // Le bouton « Confirmer » n'existe qu'au rendu suivant
          requestAnimationFrame(() => confirmer.current?.focus());
        }}
      >
        {bouton}
      </Button>
    );
  }

  const annuler = () => {
    setAConfirmer(false);
    requestAnimationFrame(() => premier.current?.focus());
  };

  return (
    <span
      data-slot="confirmation"
      className={cn("flex flex-wrap gap-2", className)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !enCours) {
          e.preventDefault();
          annuler();
        }
      }}
    >
      <Button
        ref={confirmer}
        type="submit"
        variant="destructive"
        disabled={enCours}
        aria-busy={enCours}
        aria-label={enCours ? undefined : confirmation.boutonNom}
      >
        {enCours ? texteEnCours : confirmation.bouton}
      </Button>
      <Button type="button" variant="ghost" disabled={enCours} onClick={annuler}>
        {confirmation.annuler}
      </Button>
    </span>
  );
}
