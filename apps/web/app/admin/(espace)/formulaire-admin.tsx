"use client";

import { cn } from "@kairo/ui/lib/utils";
import { Button } from "@kairo/ui/components/button";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { EtatAction } from "../../../lib/admin/etat-action";

// Un formulaire de l'administration (V03-10, V03-14) : il envoie à son action serveur, annonce le résultat (lecteurs
// d'écran compris), puis le NAVIGATEUR recharge les données (router.refresh) : jamais de redirection depuis une Server
// Action (V02-07). Les textes arrivent déjà traduits (la page est un composant serveur).
type Messages = {
  succes: string;
  formulaire: string;
  refus: string;
  deja: string;
  lie: string;
  technique: string;
  enCours: string;
};
type Props = {
  action: (precedent: EtatAction, formulaire: FormData) => Promise<EtatAction>;
  bouton: string;
  boutonNom?: string;
  messages: Messages;
  variant?: "default" | "outline" | "destructive" | "live";
  enLigne?: boolean;
  // Un bouton d'action principale sur toute la largeur, plus haut (« On est en direct », planche « media »)
  pleineLargeur?: boolean;
  // Lot V1 · Un bouton en contour vert, texte vert (planche, « Rejoindre » de « Mon église ») : l'action à faire
  accent?: boolean;
  // Vider les champs après un succès (un ajout) ; pas pour une modification, dont les champs gardent la valeur enregistrée
  reinitialiser?: boolean;
  children?: ReactNode;
};

export function FormulaireAdmin({
  action,
  bouton,
  boutonNom,
  messages,
  variant = "default",
  enLigne = false,
  pleineLargeur = false,
  accent = false,
  reinitialiser = true,
  children,
}: Props) {
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [etat, envoyer, enCours] = useActionState(action, { etat: "pret" } as EtatAction);

  useEffect(() => {
    if (etat.etat === "fait") {
      if (reinitialiser) formulaire.current?.reset();
      router.refresh();
    }
  }, [etat, router, reinitialiser]);

  const message =
    etat.etat === "fait"
      ? { texte: messages.succes, erreur: false }
      : etat.etat === "erreur"
        ? { texte: messages[etat.erreur], erreur: true }
        : null;

  return (
    <form
      ref={formulaire}
      action={envoyer}
      className={enLigne ? "flex flex-wrap items-end gap-2" : "flex flex-col gap-4"}
    >
      {children}
      <Button
        type="submit"
        variant={variant}
        disabled={enCours}
        aria-label={boutonNom}
        className={cn(
          pleineLargeur
            ? "h-14 w-full gap-2.5 text-base font-semibold"
            : enLigne
              ? undefined
              : "self-start",
          accent && "border-primary font-semibold text-primary hover:text-primary",
        )}
      >
        {enCours ? messages.enCours : bouton}
      </Button>
      {message !== null && (
        <p
          role={message.erreur ? "alert" : "status"}
          className={
            message.erreur ? "w-full text-small text-destructive" : "w-full text-small text-success"
          }
        >
          {message.texte}
        </p>
      )}
    </form>
  );
}
