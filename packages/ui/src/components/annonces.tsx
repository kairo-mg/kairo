"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "../lib/utils";
import { Icon } from "./icon";

// Le bandeau de confirmation (comme dans Moodle) : après un clic sur un bouton, un message en bas de l'écran dit ce qui
// s'est passé. Vert quand c'est fait, rouge quand ça n'a pas marché. Il vit dans la mise en page racine : il survit au
// rechargement des données (router.refresh), même quand la ligne sur laquelle on a cliqué disparaît de la liste.
//
// Lecteurs d'écran :
//   - un SUCCÈS est annoncé ici (role="status") : c'est le seul endroit où il est écrit ;
//   - un ÉCHEC est annoncé par le formulaire lui-même (role="alert" près du bouton, qui reste à l'écran) : le bandeau
//     rouge n'a donc pas de rôle, sinon il serait lu deux fois.
// Un succès s'efface après 6 secondes (le temps s'arrête tant que le pointeur ou le focus est dessus) ; un échec reste
// jusqu'à ce qu'on le ferme. Les textes arrivent de l'application (règle 14 : aucun texte ici).
export type TonAnnonce = "succes" | "erreur";
export type Annoncer = (annonce: { ton: TonAnnonce; texte: string }) => void;

type Annonce = { id: number; ton: TonAnnonce; texte: string };

const ContexteAnnonces = createContext<Annoncer | null>(null);

// null hors du fournisseur : le formulaire garde alors son message sous le bouton
export function useAnnoncer(): Annoncer | null {
  return useContext(ContexteAnnonces);
}

export const DUREE_SUCCES_MS = 6000;
// Jamais plus de trois bandeaux empilés : un clic de plus remplace le plus ancien
const MAXIMUM = 3;

export function ajouterAnnonce(liste: Annonce[], nouvelle: Annonce): Annonce[] {
  // Le même message deux fois de suite (deux acceptations) : un seul bandeau, remis à neuf
  return [...liste.filter((a) => a.texte !== nouvelle.texte), nouvelle].slice(-MAXIMUM);
}

type Props = {
  children: ReactNode;
  // Le nom de la zone (« Notifications ») et celui du bouton de fermeture (« Fermer »)
  regionLabel: string;
  fermerLabel: string;
};

export function FournisseurAnnonces({ children, regionLabel, fermerLabel }: Props) {
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const suivant = useRef(0);

  const annoncer = useCallback<Annoncer>(({ ton, texte }) => {
    suivant.current += 1;
    const id = suivant.current;
    setAnnonces((liste) => ajouterAnnonce(liste, { id, ton, texte }));
  }, []);
  const retirer = useCallback((id: number) => {
    setAnnonces((liste) => liste.filter((a) => a.id !== id));
  }, []);

  return (
    <ContexteAnnonces.Provider value={annoncer}>
      {children}
      {/* En bas de l'écran, comme les messages d'Android ou de Gmail : il ne cache ni le menu ni la flèche retour en
          haut, et reste à portée du pouce. Au-dessus de la barre d'onglets dans l'espace fidèle (globals.css). */}
      <section
        aria-label={regionLabel}
        data-slot="annonces"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4"
      >
        {annonces.map((a) => (
          <Bandeau key={a.id} annonce={a} fermerLabel={fermerLabel} onFermer={retirer} />
        ))}
      </section>
    </ContexteAnnonces.Provider>
  );
}

function Bandeau({
  annonce,
  fermerLabel,
  onFermer,
}: {
  annonce: Annonce;
  fermerLabel: string;
  onFermer: (id: number) => void;
}) {
  const [enPause, setEnPause] = useState(false);
  const succes = annonce.ton === "succes";

  useEffect(() => {
    if (!succes || enPause) return;
    const minuterie = window.setTimeout(() => onFermer(annonce.id), DUREE_SUCCES_MS);
    return () => window.clearTimeout(minuterie);
  }, [succes, enPause, annonce.id, onFermer]);

  return (
    <div
      data-slot="annonce"
      data-ton={annonce.ton}
      role={succes ? "status" : undefined}
      onPointerEnter={() => setEnPause(true)}
      onPointerLeave={() => setEnPause(false)}
      onFocus={() => setEnPause(true)}
      onBlur={() => setEnPause(false)}
      className={cn(
        "pointer-events-auto flex w-full max-w-xl items-center gap-3 rounded-card border border-l-4 bg-card py-2 pr-1 pl-4 text-item text-foreground shadow-lg",
        "transition-all duration-200 starting:opacity-0 motion-safe:starting:translate-y-2",
        succes
          ? "border-success/30 border-l-success"
          : "border-destructive/30 border-l-destructive",
      )}
    >
      <Icon
        name={succes ? "check-circle" : "alert-circle"}
        className={cn("size-5", succes ? "text-success" : "text-destructive")}
      />
      <p className="min-w-0 flex-1 py-1.5">{annonce.texte}</p>
      <button
        type="button"
        aria-label={fermerLabel}
        onClick={() => onFermer(annonce.id)}
        className="flex size-11 shrink-0 items-center justify-center rounded-button text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon name="close" className="size-5" />
      </button>
    </div>
  );
}
