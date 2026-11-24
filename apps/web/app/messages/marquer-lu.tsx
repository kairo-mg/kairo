"use client";

import { useEffect } from "react";
import { marquerMessageLu } from "./actions";

// V06-09 · Le message est marqué comme lu quand la page est AFFICHÉE dans le navigateur, pas pendant son rendu au
// serveur (un préchargement de lien ne compte pas comme une lecture).
export function MarquerLu({ id }: { id: string }) {
  useEffect(() => {
    void marquerMessageLu(id);
  }, [id]);
  return null;
}
