"use client";

import { useAnnoncer } from "@kairo/ui/components/annonces";
import { BoutonEnvoi, type Confirmation } from "@kairo/ui/components/bouton-envoi";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { EtatRole } from "./actions";

// V02-14 · Un formulaire de l'écran des rôles : il envoie à son action serveur, montre le résultat (annoncé aux
// lecteurs d'écran), puis le NAVIGATEUR recharge les données (router.refresh) : jamais de redirection depuis une
// Server Action (V02-07). Les champs viennent de la page (composants serveur).
type Props = {
  action: (precedent: EtatRole, formulaire: FormData) => Promise<EtatRole>;
  bouton: string;
  // Le nom complet du bouton pour les lecteurs d'écran, quand il y en a plusieurs semblables (« Retirer… de Marie »)
  boutonNom?: string;
  variant?: "default" | "outline" | "destructive";
  enLigne?: boolean;
  // Retirer un rôle, refuser une proposition : confirmer avant d'envoyer (bouton-envoi.tsx)
  confirmation?: Confirmation;
  children?: ReactNode;
};

export function FormulaireRole({
  action,
  bouton,
  boutonNom,
  variant = "default",
  enLigne = false,
  confirmation,
  children,
}: Props) {
  const t = useTranslations("admin.roles");
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [etat, envoyer, enCours] = useActionState(action, { etat: "pret" } as EtatRole);

  const annoncer = useAnnoncer();

  const message =
    etat.etat === "fait"
      ? { texte: t(etat.message), erreur: false }
      : etat.etat === "erreur"
        ? {
            texte: {
              formulaire: t("erreurFormulaire"),
              refus: t("erreurRefus"),
              deja: t("erreurDeja"),
              sansPrincipal: t("erreurSansPrincipal"),
              technique: t("erreurTechnique"),
            }[etat.erreur],
            erreur: true,
          }
        : null;

  // Le résultat dans le bandeau de confirmation (app/annonces.tsx), qui survit au rechargement des données
  useEffect(() => {
    if (etat.etat === "pret" || message === null) return;
    annoncer?.({ ton: message.erreur ? "erreur" : "succes", texte: message.texte });
    if (etat.etat === "fait") {
      formulaire.current?.reset();
      router.refresh();
    }
    // Une seule annonce par résultat : etat change d'objet à chaque envoi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat]);

  // Sans bandeau, le succès reste écrit sous le bouton ; un échec y reste toujours
  const sousLeBouton = message !== null && (message.erreur || annoncer === null) ? message : null;

  return (
    <form
      ref={formulaire}
      action={envoyer}
      className={enLigne ? "flex flex-wrap items-center gap-2" : "flex flex-col gap-4"}
    >
      {children}
      <BoutonEnvoi
        bouton={bouton}
        boutonNom={boutonNom}
        enCours={enCours}
        texteEnCours={t("enCours")}
        variant={variant}
        className={enLigne ? undefined : "self-start"}
        confirmation={confirmation}
      />
      {sousLeBouton !== null && (
        <p
          role={sousLeBouton.erreur ? "alert" : "status"}
          className={
            sousLeBouton.erreur ? "text-small text-destructive" : "text-small text-success"
          }
        >
          {sousLeBouton.texte}
        </p>
      )}
    </form>
  );
}
