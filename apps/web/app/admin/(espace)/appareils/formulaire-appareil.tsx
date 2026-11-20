"use client";

import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, type ReactNode } from "react";
import type { EtatAppareil } from "./actions";

// V02-16 · Un bouton de déconnexion d'appareil : action serveur, résultat annoncé, puis rechargement des données.
type Props = {
  action: (precedent: EtatAppareil, formulaire: FormData) => Promise<EtatAppareil>;
  bouton: string;
  boutonNom?: string;
  children?: ReactNode;
};

export function FormulaireAppareil({ action, bouton, boutonNom, children }: Props) {
  const t = useTranslations("admin.appareils");
  const router = useRouter();
  const [etat, envoyer, enCours] = useActionState(action, { etat: "pret" } as EtatAppareil);

  useEffect(() => {
    if (etat.etat === "fait") router.refresh();
  }, [etat, router]);

  return (
    <form action={envoyer} className="flex flex-wrap items-center gap-2">
      {children}
      <Button type="submit" variant="outline" disabled={enCours} aria-label={boutonNom}>
        {enCours ? t("enCours") : bouton}
      </Button>
      {etat.etat === "erreur" && (
        <p role="alert" className="text-small text-destructive">
          {t("erreur")}
        </p>
      )}
    </form>
  );
}
