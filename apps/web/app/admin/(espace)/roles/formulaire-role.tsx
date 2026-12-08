"use client";

import { Button } from "@kairo/ui/components/button";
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
  children?: ReactNode;
};

export function FormulaireRole({
  action,
  bouton,
  boutonNom,
  variant = "default",
  enLigne = false,
  children,
}: Props) {
  const t = useTranslations("admin.roles");
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [etat, envoyer, enCours] = useActionState(action, { etat: "pret" } as EtatRole);

  useEffect(() => {
    if (etat.etat === "fait") {
      formulaire.current?.reset();
      router.refresh();
    }
  }, [etat, router]);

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

  return (
    <form
      ref={formulaire}
      action={envoyer}
      className={enLigne ? "flex flex-wrap items-center gap-2" : "flex flex-col gap-4"}
    >
      {children}
      <Button
        type="submit"
        variant={variant}
        disabled={enCours}
        aria-label={boutonNom}
        className={enLigne ? undefined : "self-start"}
      >
        {enCours ? t("enCours") : bouton}
      </Button>
      {message !== null && (
        <p
          role={message.erreur ? "alert" : "status"}
          className={message.erreur ? "text-small text-destructive" : "text-small text-success"}
        >
          {message.texte}
        </p>
      )}
    </form>
  );
}
