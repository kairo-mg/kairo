"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "../lib/utils";
import { Icon } from "./icon";

// Lot R5 · Le menu de l'administration au téléphone (moins de 768 px). La colonne d'icônes y prenait 52 px sur 390 et
// coupait le nom de l'église : elle est cachée, et un bouton « Menu » dans la barre du haut ouvre le MÊME menu en
// panneau, libellés visibles. Sur la tablette et l'ordinateur, rien ne change.
//
// L'état « ouvert » est l'attribut data-mobile-open du menu (comme data-open pour « garder ouvert ») : le CSS de
// AdminShell montre le panneau et le voile. Le bouton (barre du haut) et le panneau (dans le menu) sont deux composants
// séparés, rendus par le serveur à deux endroits ; ils se parlent par un événement de la fenêtre.
//
// Comme une boîte de dialogue : le reste de la page devient inerte (ni clic, ni clavier, ni lecteur d'écran), le focus
// va au bouton « Fermer le menu », Échap, le voile ou ce bouton ferment et rendent le focus au bouton « Menu ». Un lien
// du menu ferme aussi le panneau : la page suivante s'affiche dessous.
//
// Réseau lent : avant que React soit chargé, un bouton ne ferait rien et l'appui serait perdu. « Menu » est alors un lien
// vers l'ancre du menu : le navigateur la retient dans l'adresse, et le menu s'ouvre dès que React est prêt.

const EVENEMENT = "kairo:menu-administration";
const ID_BOUTON = "menu-administration-bouton";
export const ID_MENU_ADMINISTRATION = "menu-administration";
const ANCRE = `#${ID_MENU_ADMINISTRATION}`;
const sansAbonnement = () => () => undefined;

function menu() {
  return document.getElementById(ID_MENU_ADMINISTRATION);
}

function annoncer(ouvert: boolean) {
  // Fermé : l'ancre d'un appui précoce quitte l'adresse, sinon un rechargement rouvrirait le menu
  // (état null : Next suit alors le changement ; avec son propre état, il remettrait l'ancre)
  if (!ouvert && window.location.hash === ANCRE) {
    const { pathname, search } = window.location;
    window.history.replaceState(null, "", pathname + search);
  }
  window.dispatchEvent(new CustomEvent<boolean>(EVENEMENT, { detail: ouvert }));
}

function useEtatMenu() {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    const ecouter = (e: Event) => setOuvert((e as CustomEvent<boolean>).detail);
    window.addEventListener(EVENEMENT, ecouter);
    // Un appui d'avant React : le dernier des deux composants à se charger prévient aussi l'autre
    if (window.location.hash === ANCRE) annoncer(true);
    return () => window.removeEventListener(EVENEMENT, ecouter);
  }, []);
  return ouvert;
}

// Le bouton « Menu », dans la barre du haut, au téléphone seulement
export function RailMobileButton({ label }: { label: string }) {
  const ouvert = useEtatMenu();
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const className =
    "-ml-1.5 flex h-11 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-small font-medium text-foreground outline-none hover:bg-surface-muted/30 focus-visible:ring-2 focus-visible:ring-ring md:hidden";
  if (!pret) {
    return (
      <a id={ID_BOUTON} href={ANCRE} className={className}>
        <Icon name="menu" />
        {label}
      </a>
    );
  }
  return (
    <button
      id={ID_BOUTON}
      type="button"
      aria-controls={ID_MENU_ADMINISTRATION}
      aria-expanded={ouvert}
      onClick={() => annoncer(true)}
      className={className}
    >
      <Icon name="menu" />
      {label}
    </button>
  );
}

// En haut du panneau : « Fermer le menu », et tout le comportement de dialogue
export function RailMobilePanel({ closeLabel }: { closeLabel: string }) {
  const ouvert = useEtatMenu();
  const fermer = useRef<HTMLButtonElement>(null);
  // Fermé par Échap, le voile ou « Fermer le menu » : le focus revient au bouton « Menu », une fois la barre du haut
  // redevenue atteignable (le nettoyage de l'effet précédent a levé l'inertie). Pas après un lien : la page change.
  const rendreLeFocus = useRef(false);

  useEffect(() => {
    const nav = menu();
    if (nav === null) return;
    const coque = nav.closest("[data-espace='admin']");
    const reste = [coque?.querySelector("header"), document.getElementById("contenu")].filter(
      (e): e is HTMLElement => e instanceof HTMLElement,
    );
    nav.toggleAttribute("data-mobile-open", ouvert);
    reste.forEach((e) => (e.inert = ouvert));
    if (!ouvert) {
      if (rendreLeFocus.current) document.getElementById(ID_BOUTON)?.focus();
      rendreLeFocus.current = false;
      return;
    }
    fermer.current?.focus();

    const fermerEtRendreLeFocus = () => {
      rendreLeFocus.current = true;
      annoncer(false);
    };
    const clavier = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermerEtRendreLeFocus();
    };
    const clic = (e: MouseEvent) => {
      const cible = e.target instanceof Element ? e.target : null;
      if (cible?.closest("[data-rail-voile]")) fermerEtRendreLeFocus();
      // Un lien du menu : la navigation se fait, le panneau se ferme
      else if (cible?.closest("a")) annoncer(false);
    };
    // Passé à 768 px ou plus (rotation, fenêtre élargie), le panneau n'existe plus : ne rien laisser d'inerte
    const largeur = window.matchMedia("(min-width: 48rem)");
    const elargi = () => {
      if (largeur.matches) annoncer(false);
    };
    document.addEventListener("keydown", clavier);
    nav.addEventListener("click", clic);
    largeur.addEventListener("change", elargi);
    return () => {
      document.removeEventListener("keydown", clavier);
      nav.removeEventListener("click", clic);
      largeur.removeEventListener("change", elargi);
      reste.forEach((e) => (e.inert = false));
    };
  }, [ouvert]);

  return (
    <div className={cn("mb-1 hidden shrink-0 justify-end", ouvert && "max-md:flex")}>
      <button
        ref={fermer}
        type="button"
        onClick={() => {
          rendreLeFocus.current = true;
          annoncer(false);
        }}
        className="flex h-11 items-center gap-2 rounded-md px-2.25 text-small font-medium text-foreground outline-none hover:bg-surface-muted/30 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon name="close" />
        {closeLabel}
      </button>
    </div>
  );
}
