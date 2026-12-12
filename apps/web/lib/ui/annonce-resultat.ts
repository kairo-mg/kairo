"use client";

import { useAnnoncer } from "@kairo/ui/components/annonces";
import { useEffect, useRef } from "react";

// Le résultat d'une action dans le bandeau de confirmation (app/annonces.tsx), une seule fois par résultat :
// `resultat` est l'état renvoyé par l'action (il change d'objet à chaque envoi), `message` ce qu'on en dit.
// Renvoie vrai quand le bandeau s'occupe du SUCCÈS : le formulaire n'écrit alors plus « c'est fait » sous le bouton
// (sinon les lecteurs d'écran l'entendraient deux fois). Un échec reste aussi sous le bouton, en role="alert".
export function useAnnonceResultat(
  resultat: unknown,
  message: { texte: string; erreur: boolean } | null,
): boolean {
  const annoncer = useAnnoncer();
  const dernier = useRef<unknown>(resultat);
  useEffect(() => {
    if (resultat === dernier.current) return;
    dernier.current = resultat;
    if (message !== null && message.texte !== "") {
      annoncer?.({ ton: message.erreur ? "erreur" : "succes", texte: message.texte });
    }
    // Seul un nouveau résultat déclenche une annonce ; le message est calculé à chaque rendu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultat]);
  return annoncer !== null;
}
