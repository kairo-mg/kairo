import { cva } from "class-variance-authority";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { ID_MENU_ADMINISTRATION, RailMobilePanel } from "./rail-mobile";

// V02-12 · Le gabarit de l'administration (planche v1.6, fonction desktop, classes kx-* et ka-*) : barre du haut, menu
// en barre d'icônes à gauche qui s'ouvre au survol (ou au clavier) avec les libellés, « garder le menu ouvert ».
// Partagé : il servira aussi à la console Kaïro (2027). Il ne connaît NI les liens de l'application, NI ses textes :
// l'application lui passe tout (next/link, next-intl), pour que ce paquet ne dépende pas de Next.js.
//
// Sans JavaScript : l'ouverture au survol et au focus CLAVIER (:focus-visible) est en CSS (groupe « rail »). Pas au simple
// focus : après un clic de souris sur un lien, le focus reste dans le menu, qui resterait ouvert par-dessus la nouvelle
// page (corrigé avec V03-10). Seul le bouton « garder ouvert » est un composant client (rail-pin-button.tsx). L'état « gardé ouvert » est l'attribut data-open du menu, que le
// serveur pose d'après la préférence mémorisée : pas de clignement au chargement.
//
// Écarts voulus avec la planche : éléments de 44 px au lieu de 36 (règle 15, la tablette est tactile) ; le contenu
// défile sous une barre du haut et un menu fixes ; fond à 25 % du gris au lieu d'environ 40 % : le texte secondaire
// (text-body) y garde 4,5 : 1 (adaptation 4 de la charte).

type ShellProps = {
  /** La barre du haut (AdminTopBar) */
  topBar: ReactNode;
  /** Le nom du menu pour les lecteurs d'écran (« Administration ») */
  navLabel: string;
  /** Le menu gardé ouvert (préférence mémorisée) */
  railOpen: boolean;
  /** Le contenu du menu : RailItem, RailSection, RailFooter */
  rail: ReactNode;
  /** Le lien d'évitement « Aller au contenu », pour le clavier */
  skipLabel: string;
  /** Lot R5 · « Fermer le menu », en haut du panneau au téléphone */
  closeMenuLabel: string;
  children: ReactNode;
};

export function AdminShell({
  topBar,
  navLabel,
  railOpen,
  rail,
  skipLabel,
  closeMenuLabel,
  children,
}: ShellProps) {
  return (
    <div data-espace="admin" className="flex h-dvh flex-col bg-background text-foreground">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-button bg-primary px-4 py-3 text-small font-medium text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        {skipLabel}
      </a>
      {topBar}
      <div className="flex min-h-0 flex-1">
        {/* Lot R5 · Au téléphone (moins de 768 px), le menu est caché ; le bouton « Menu » de la barre du haut l'ouvre
            en panneau par-dessus la page (data-mobile-open), libellés visibles, sur un voile qui le ferme */}
        <nav
          id={ID_MENU_ADMINISTRATION}
          aria-label={navLabel}
          data-admin-rail=""
          data-open={railOpen ? "" : undefined}
          className="group/rail relative z-10 w-13 shrink-0 data-open:w-58 max-md:hidden max-md:data-mobile-open:fixed max-md:data-mobile-open:inset-y-0 max-md:data-mobile-open:left-0 max-md:data-mobile-open:z-40 max-md:data-mobile-open:block"
        >
          <div
            aria-hidden="true"
            data-rail-voile=""
            className="fixed inset-0 -z-10 hidden bg-foreground/40 max-md:group-data-mobile-open/rail:block"
          />
          <div className="absolute inset-y-0 left-0 flex w-13 flex-col gap-1 overflow-x-hidden overflow-y-auto overscroll-contain border-r border-border bg-surface px-2 py-2.5 transition-all duration-150 group-has-focus-visible/rail:w-58 group-has-focus-visible/rail:shadow-lg group-hover/rail:w-58 group-hover/rail:shadow-lg group-data-open/rail:w-58 group-data-open/rail:shadow-none max-md:w-72 max-md:shadow-lg">
            <RailMobilePanel closeLabel={closeMenuLabel} />
            {rail}
          </div>
        </nav>
        <main
          id="contenu"
          tabIndex={-1}
          className="min-w-0 flex-1 overflow-y-auto overscroll-contain outline-none"
        >
          {/* 1 060 px de contenu, comme la planche, sur un grand écran (breakpoint « large », 1 480 px : le menu ouvert au
              survol, 232 px, ne recouvre alors aucun bouton). En dessous, 980 px de contenu. */}
          <div className="mx-auto flex w-full max-w-265 large:max-w-285 flex-col gap-5 px-5 pt-8 pb-14 md:px-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

type TopBarProps = {
  /** Le logo de l'organisation (une <img>, jamais en dur), ou rien */
  logo?: ReactNode;
  /** Le nom de l'organisation (la communauté) */
  organization: string;
  /** Après la barre oblique : l'église (et, avec V02-13, son sélecteur) */
  context?: ReactNode;
  /** À droite : l'avatar, plus tard la recherche et les notifications */
  actions?: ReactNode;
  /** Lot R5 · Le bouton « Menu » (RailMobileButton), au téléphone seulement */
  menuButton?: ReactNode;
};

// Lot R5 · Au téléphone, le nom de la communauté laisse la place au bouton « Menu » et au nom de l'église (le logo reste)
export function AdminTopBar({ logo, organization, context, actions, menuButton }: TopBarProps) {
  return (
    <header className="flex h-13 shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3.5">
      {menuButton}
      <div className="flex min-w-0 items-center gap-2 text-small font-medium text-foreground">
        {logo}
        <span className="font-semibold whitespace-nowrap max-md:sr-only">{organization}</span>
        {context !== undefined && (
          <>
            <span
              aria-hidden="true"
              className="mx-1 h-4.5 w-px rotate-12 bg-muted-foreground max-md:hidden"
            />
            {/* Au téléphone, le nom de l'église passe sur deux lignes plutôt que d'être coupé (audit du 7 décembre) */}
            <div className="min-w-0 truncate max-md:line-clamp-2 max-md:leading-tight max-md:whitespace-normal">
              {context}
            </div>
          </>
        )}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2.5">{actions}</div>
    </header>
  );
}

// Les initiales d'une personne, dans un rond (barre du haut)
export function AdminAvatar({ initials }: { initials: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 items-center justify-center rounded-full bg-brand/10 text-meta font-bold text-brand-dark"
    >
      {initials}
    </span>
  );
}

// Un élément du menu (lien ou bouton). Actif : texte foncé, icône et barre à gauche aux couleurs de l'église.
export const railItemVariants = cva(
  "relative flex h-11 w-full shrink-0 items-center gap-3 rounded-md px-2.25 text-left text-small whitespace-nowrap outline-none transition-colors hover:bg-surface-muted/30 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
  {
    variants: {
      active: {
        true: "bg-surface-muted/30 font-medium text-foreground before:absolute before:inset-y-2 before:-left-2 before:w-0.75 before:rounded-r-sm before:bg-brand",
        false: "text-muted-foreground",
      },
    },
    defaultVariants: { active: false },
  },
);

export function railIconClass(active: boolean) {
  return active ? "text-brand" : undefined;
}

// Le libellé d'un élément : caché quand le menu est replié, visible au survol, au focus ou quand il est gardé ouvert.
// Caché par l'opacité seulement : les lecteurs d'écran le lisent toujours (c'est le nom du lien).
// Lot R5 · Au téléphone, le menu ne s'affiche qu'en panneau : libellés toujours visibles.
const revealed =
  "opacity-0 transition-opacity duration-100 group-has-focus-visible/rail:opacity-100 group-hover/rail:opacity-100 group-data-open/rail:opacity-100 max-md:opacity-100";

export function RailLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("flex min-w-0 flex-1 items-center gap-2", revealed, className)}>
      {children}
    </span>
  );
}

// Un titre de groupe (« Administration »), sur un trait
export function RailSection({ title }: { title: string }) {
  return (
    <div className="relative mt-1.5 mb-0.5 flex h-5.5 shrink-0 items-center px-2.25 whitespace-nowrap">
      <span aria-hidden="true" className="absolute inset-x-2.25 top-1/2 border-t border-border" />
      <span
        className={cn(
          "relative bg-surface pr-2 text-meta font-medium text-muted-foreground",
          revealed,
        )}
      >
        {title}
      </span>
    </div>
  );
}

// Le bas du menu : « garder ouvert », la personne connectée, la déconnexion
export function RailFooter({ children, person }: { children: ReactNode; person?: string }) {
  return (
    <div className="mt-auto flex flex-col gap-1">
      {children}
      {person !== undefined && (
        <div className="border-t border-border px-2.25 pt-2 pb-0.5 whitespace-nowrap">
          <span className={cn("block truncate text-meta text-muted-foreground", revealed)}>
            {person}
          </span>
        </div>
      )}
    </div>
  );
}
