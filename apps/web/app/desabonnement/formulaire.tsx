"use client";

import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { seDesabonner, type EtatDesabonnement } from "./actions";

// V06-08 · Ouvrir le lien ne désabonne pas : un bouton le confirme. Les filtres de courriels qui ouvrent les liens tout
// seuls ne désabonnent donc personne par erreur.
export function FormulaireDesabonnement({ jeton }: { jeton: string }) {
  const t = useTranslations("fidele.desabonnement");
  const [etat, envoyer, enCours] = useActionState(seDesabonner, {
    etat: "pret",
  } as EtatDesabonnement);
  if (etat.etat === "fait")
    return (
      <p role="status" className="text-item text-foreground">
        {t("fait", { eglise: etat.eglise })}
      </p>
    );
  if (etat.etat === "invalide")
    return (
      <p role="alert" className="text-item text-foreground">
        {t("invalide")}
      </p>
    );
  return (
    <form action={envoyer} className="flex flex-col gap-4">
      <input type="hidden" name="jeton" value={jeton} />
      <p className="text-item text-muted-foreground">{t("texte")}</p>
      <Button type="submit" className="w-full" disabled={enCours}>
        {enCours ? t("enCours") : t("bouton")}
      </Button>
    </form>
  );
}
