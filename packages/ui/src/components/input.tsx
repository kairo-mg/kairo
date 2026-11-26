import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "../lib/utils";

// Champ de saisie (V02-07), d'après la planche v1.6 (.field input, ligne 147) : 44 px de haut (règle 15, cible tactile),
// coins de 10 px (jeton rounded-field), texte de 14 px sur ordinateur, bordure du rôle « input » du thème (contraste
// 3 : 1, WCAG 1.4.11), anneau de focus aux couleurs de l'église. Aucune couleur ni taille en dur (règle 10).
// Lot P4 · Sur téléphone et au toucher, le thème web (apps/web/app/globals.css) porte TOUS les champs (input, select,
// textarea) à 16 px au moins : en dessous, Safari zoome la page au toucher d'un champ. Une classe locale (text-small,
// text-copy) ne peut pas abaisser ce plancher ; e2e/natif.spec.ts le vérifie sur les profils iPhone et Android.
function Input({ className, ...props }: InputPrimitive.Props) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        "h-button w-full min-w-0 rounded-field border border-input bg-background px-3 text-copy text-foreground outline-none",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
