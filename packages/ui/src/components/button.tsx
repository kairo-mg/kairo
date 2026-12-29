import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-button border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all outline-none select-none disabled:pointer-events-none aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        outline:
          "border-border bg-card hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
        // V06-11 · « On est en direct » (planche « btn-live ») : le seul bouton rouge plein, texte blanc
        live: "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/40",
      },
      // Règle 15 : une cible tactile fait au moins 44 px : h-button et size-button viennent du jeton --button-height (globals.css). Les tailles xs, sm et icon-xs, icon-sm restent plus petites : à éviter sur téléphone.
      size: {
        default:
          "h-button gap-1.5 px-4.5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        xs: "h-6 gap-1 rounded-md px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-md px-2.5 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-button",
        "icon-xs":
          "size-6 rounded-md in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-md in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      // v1.7 · Le rebord « touche », l'état appuyé, le focus et l'état désactivé viennent de globals.css (data-variant)
      data-variant={variant ?? "default"}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;

// v1.7 · Le rebord « touche » d'un bouton qui n'est pas le composant Button (un lien, un bouton d'envoi de formulaire
// qui prend buttonVariants) : data-touche={toucheDe(variant)}. Les variantes sans rebord (ghost, link) n'en ont pas.
const TOUCHE: Record<ButtonVariant, string | undefined> = {
  default: "principal",
  outline: "contour",
  secondary: "tonal",
  destructive: "danger",
  live: "direct",
  ghost: undefined,
  link: undefined,
};

function toucheDe(variant: ButtonVariant | null | undefined = "default"): string | undefined {
  return TOUCHE[variant ?? "default"];
}

export { Button, buttonVariants, toucheDe };
