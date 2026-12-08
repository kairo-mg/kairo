"use client";

import { useState } from "react";
import { cn } from "../lib/utils";
import { Icon } from "./icon";
import { Input } from "./input";

// Pages de connexion · Un champ de mot de passe avec un bouton « afficher / masquer » (utile aux aînés, règle 15).
// Le bouton fait 44 px (cible tactile), annonce son état (aria-pressed) et ses libellés viennent de l'application
// (règle 14 : aucun texte ici). Le champ garde son nom et son autocomplete : le gestionnaire de mots de passe suit.
type Props = Omit<React.ComponentProps<typeof Input>, "type"> & {
  labelShow: string;
  labelHide: string;
};

function PasswordInput({ className, labelShow, labelHide, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative flex w-full min-w-0">
      <Input type={visible ? "text" : "password"} className={cn("pr-12", className)} {...props} />
      <button
        type="button"
        aria-label={visible ? labelHide : labelShow}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-field text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon name={visible ? "eye-off" : "eye"} className="size-5" aria-hidden />
      </button>
    </span>
  );
}

export { PasswordInput };
