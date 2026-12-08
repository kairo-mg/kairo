"use client";

import { useRef, useState } from "react";
import { RailLabel, railItemVariants } from "./admin-shell";
import { Icon } from "./icon";

// V02-12 · « Garder le menu ouvert » / « Replier le menu ». La préférence est MÉMORISÉE dans un cookie (une simple
// préférence d'affichage, rien de sensible) : le serveur la relit et rend le menu ouvert dès le premier affichage.
// Le libellé change avec l'état (pas d'aria-pressed en plus : un bouton dont le nom change ne l'annonce pas deux fois).
type Props = {
  initialOpen: boolean;
  openLabel: string;
  closeLabel: string;
  /** Le cookie de la préférence, et le chemin où il vaut (« /admin ») */
  cookieName: string;
  cookiePath: string;
};

const UN_AN = 60 * 60 * 24 * 365;

export function RailPinButton({
  initialOpen,
  openLabel,
  closeLabel,
  cookieName,
  cookiePath,
}: Props) {
  const [open, setOpen] = useState(initialOpen);
  const bouton = useRef<HTMLButtonElement>(null);

  function basculer() {
    const suivant = !open;
    setOpen(suivant);
    // Le menu est rendu par le serveur : on bascule son attribut, sans le rendre de nouveau
    bouton.current?.closest("[data-admin-rail]")?.toggleAttribute("data-open", suivant);
    const securise = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${cookieName}=${suivant ? "1" : "0"}; Path=${cookiePath}; Max-Age=${UN_AN}; SameSite=Lax${securise}`;
  }

  return (
    <button
      ref={bouton}
      type="button"
      onClick={basculer}
      className={railItemVariants({ active: false })}
    >
      <Icon name={open ? "chevron-left" : "chevron-right"} />
      <RailLabel>{open ? closeLabel : openLabel}</RailLabel>
    </button>
  );
}
