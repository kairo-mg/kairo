"use client";

import { cn } from "@kairo/ui/lib/utils";
import { useAnnoncer } from "@kairo/ui/components/annonces";
import { BoutonEnvoi, type Confirmation } from "@kairo/ui/components/bouton-envoi";
import type { IconName } from "@kairo/ui/components/icon";
import { Button, buttonVariants, toucheDe } from "@kairo/ui/components/button";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { EtatAction } from "../../../lib/admin/etat-action";

// Un formulaire de l'administration (V03-10, V03-14) : il envoie à son action serveur, annonce le résultat (lecteurs
// d'écran compris), puis le NAVIGATEUR recharge les données (router.refresh) : jamais de redirection depuis une Server
// Action (V02-07). Les textes arrivent déjà traduits (la page est un composant serveur).
//
// Le résultat s'affiche dans le bandeau de confirmation (app/annonces.tsx) : vert quand c'est fait,
// rouge quand ça n'a pas marché. Le bandeau survit au rechargement, même quand la ligne sur laquelle on a cliqué
// disparaît (une demande acceptée). Un échec reste AUSSI écrit sous le bouton (role="alert") : on voit quel
// formulaire corriger.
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
  // Une action qu'on ne défait pas d'un geste (refuser, retirer) : confirmer avant d'envoyer (bouton-envoi.tsx).
  // Avec `auto` : éteindre un interrupteur demande de confirmer (`question` dit la conséquence) ; l'allumer, non
  confirmation?: Confirmation & { question?: string };
  // Lot C (audit de l'app fidèle) · Enregistrer dès qu'un champ change (un interrupteur, une liste), comme les réglages
  // d'une application native : pas de bouton « Enregistrer ». Sans JavaScript, le bouton revient (<noscript>).
  auto?: boolean;
  // Avec `auto` : après un refus, l'interrupteur revient à la valeur enregistrée (il ne ment pas sur l'état réel)
  retablirSiErreur?: boolean;
  // Une icône devant le texte du bouton
  icone?: IconName;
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
  confirmation,
  auto = false,
  retablirSiErreur = false,
  icone,
  children,
}: Props) {
  const router = useRouter();
  const annoncer = useAnnoncer();
  const formulaire = useRef<HTMLFormElement>(null);
  const confirmer = useRef<HTMLButtonElement>(null);
  const [aConfirmer, setAConfirmer] = useState(false);
  const [etat, envoyer, enCours] = useActionState(action, { etat: "pret" } as EtatAction);

  // React 19 remet un <form action={…}> à zéro après CHAQUE envoi : les champs reprennent leur valeur du premier
  // affichage. Une liste déroulante (<select>) la garde même après router.refresh() : le fidèle voyait l'ancienne
  // valeur juste après « Enregistré » (sexe, anniversaire), alors que la base était à jour. On envoie donc nous-mêmes
  // (preventDefault puis une transition) : React n'efface plus rien, et seul `reinitialiser` vide les champs.
  // Sans JavaScript, l'attribut action reste : le formulaire marche toujours.
  const soumettre = (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    setAConfirmer(false);
    const donnees = new FormData(evenement.currentTarget, submitter(evenement));
    startTransition(() => envoyer(donnees));
  };

  useEffect(() => {
    if (etat.etat === "pret") return;
    if (etat.etat === "fait") {
      annoncer?.({ ton: "succes", texte: messages.succes });
      if (reinitialiser) formulaire.current?.reset();
      router.refresh();
    } else {
      annoncer?.({ ton: "erreur", texte: messages[etat.erreur] });
      if (retablirSiErreur) formulaire.current?.reset();
    }
    // Une seule annonce par résultat : etat change d'objet à chaque envoi ; les messages, eux, ne changent pas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat]);

  const avecConfirmation = confirmation !== undefined;
  // L'événement « change » du navigateur, pas le onChange de React (qui suit chaque frappe) : une heure n'est envoyée
  // qu'une fois complète, une case ou une liste dès qu'on la touche
  useEffect(() => {
    const element = formulaire.current;
    if (!auto || element === null) return;
    const envoyerAuChangement = (evenement: Event) => {
      const champ = evenement.target;
      if (avecConfirmation && champ instanceof HTMLInputElement && champ.type === "checkbox") {
        // Éteint : on demande d'abord. Rallumé avant d'avoir confirmé : rien n'a changé, rien à envoyer.
        if (!champ.checked) {
          setAConfirmer(true);
          requestAnimationFrame(() => confirmer.current?.focus());
          return;
        }
        if (champ.defaultChecked) {
          setAConfirmer(false);
          return;
        }
      }
      element.requestSubmit();
    };
    element.addEventListener("change", envoyerAuChangement);
    return () => element.removeEventListener("change", envoyerAuChangement);
  }, [auto, avecConfirmation]);

  // « Annuler » ou Échap : l'interrupteur reprend sa valeur enregistrée, et le focus y revient
  const annuler = () => {
    setAConfirmer(false);
    formulaire.current?.reset();
    formulaire.current?.querySelector<HTMLInputElement>("input[type=checkbox]")?.focus();
  };

  // Sans bandeau (hors du fournisseur), le succès reste écrit sous le bouton
  const message =
    etat.etat === "fait" && annoncer === null
      ? { texte: messages.succes, erreur: false }
      : etat.etat === "erreur"
        ? { texte: messages[etat.erreur], erreur: true }
        : null;

  const classeBouton = cn(
    pleineLargeur
      ? "h-14 w-full gap-2.5 text-base font-semibold"
      : enLigne
        ? undefined
        : "self-start",
    accent && "border-primary font-semibold text-primary hover:text-primary",
  );

  return (
    <form
      ref={formulaire}
      action={envoyer}
      onSubmit={soumettre}
      className={enLigne ? "flex flex-wrap items-end gap-2" : "flex flex-col gap-4"}
    >
      {children}
      {auto && aConfirmer && confirmation !== undefined && (
        <div
          role="group"
          aria-label={confirmation.boutonNom}
          className="flex flex-col gap-2.5"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.preventDefault();
            annuler();
          }}
        >
          {confirmation.question !== undefined && (
            <p className="text-small text-foreground">{confirmation.question}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              ref={confirmer}
              type="submit"
              variant="destructive"
              aria-label={confirmation.boutonNom}
            >
              {confirmation.bouton}
            </Button>
            <Button type="button" variant="ghost" className="px-3" onClick={annuler}>
              {confirmation.annuler}
            </Button>
          </div>
        </div>
      )}
      {auto ? (
        <noscript>
          <button
            type="submit"
            data-touche={toucheDe(variant)}
            className={cn(buttonVariants({ variant }), classeBouton)}
          >
            {bouton}
          </button>
        </noscript>
      ) : (
        <BoutonEnvoi
          bouton={bouton}
          boutonNom={boutonNom}
          enCours={enCours}
          texteEnCours={messages.enCours}
          variant={variant}
          className={classeBouton}
          icone={icone}
          confirmation={confirmation}
        />
      )}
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

// Le bouton qui a envoyé le formulaire (son name et sa value comptent dans les données, comme sans JavaScript)
function submitter(evenement: FormEvent<HTMLFormElement>): HTMLElement | null {
  const natif = evenement.nativeEvent;
  return typeof SubmitEvent !== "undefined" && natif instanceof SubmitEvent
    ? natif.submitter
    : null;
}
