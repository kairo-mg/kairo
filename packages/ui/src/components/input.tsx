import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "../lib/utils";

// Champ de saisie (V02-07), d'après la planche v1.6 (.field input, ligne 147) : 44 px de haut (règle 15, cible tactile),
// coins de 10 px (jeton rounded-field), texte de 14 px, bordure du rôle « input » du thème (contraste 3 : 1, WCAG
// 1.4.11), anneau de focus aux couleurs de l'église. Aucune couleur ni taille en dur (règle 10).
// Le thème web relève la saisie sur petit écran et au toucher ; les classes locales ne doivent pas abaisser ce plancher.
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
