import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

// Interrupteur (lot D1), d'après la planche v1.6 (.sw, ligne 143) : 48 × 28 px, pastille blanche de 22 px, vert de
// l'église quand il est allumé. Pour les choix « activé ou non » seulement ; une confirmation reste une case à cocher.
// C'est une vraie case à cocher (input type="checkbox") restylée, avec role="switch" : elle marche sans JavaScript, dans
// un composant serveur, et le formulaire envoie exactement la même valeur qu'avant (« on », ou la valeur donnée).
// La cible tactile de 44 px (règle 15) est la ligne entière : placer l'interrupteur dans son <label>.
// Éteint, la piste prend la couleur des bordures de champ (rôle « input », contraste 3 : 1 sur fond blanc, WCAG 1.4.11),
// plus foncée que le gris de la planche, qui ne l'atteint pas. Aucune couleur ni taille en dur (règle 10).
function Switch({ className, ...props }: Omit<ComponentProps<"input">, "type" | "role">) {
  return (
    <input
      type="checkbox"
      role="switch"
      data-slot="switch"
      className={cn(
        "relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-input p-0.75 outline-none",
        "transition-colors duration-150 motion-reduce:transition-none checked:bg-primary",
        "before:block before:size-5.5 before:rounded-full before:bg-background before:shadow-sm",
        "before:transition-transform before:duration-150 motion-reduce:before:transition-none checked:before:translate-x-5",
        "focus-visible:ring-3 focus-visible:ring-ring/50",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Switch };
