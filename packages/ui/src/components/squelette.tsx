import type { ReactNode } from "react";
import { cn } from "../lib/utils";

// Lot P3 · Le squelette d'un écran qui se prépare : des blocs à la place du contenu, à la même taille, pour que rien ne
// saute quand le contenu arrive. Couleurs du thème (bg-muted), aucune taille en dur (règle 10) : chaque écran donne la
// forme de ses blocs avec l'échelle de Tailwind. La pulsation s'arrête si l'on réduit les animations (motion-safe:).
export function Squelette({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-slot="squelette"
      className={cn("rounded-card bg-muted motion-safe:animate-pulse", className)}
    />
  );
}

// La zone qui attend : annoncée aux lecteurs d'écran par un seul texte (« Chargement… », traduit par la page : règle
// 14), jamais par chaque bloc.
export function ZoneEnChargement({
  libelle,
  className,
  children,
}: {
  libelle: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" data-chargement="" className={className}>
      <span className="sr-only">{libelle}</span>
      {children}
    </div>
  );
}
