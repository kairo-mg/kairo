"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { actionMotDePasse, type EtatMotDePasse } from "./securite-actions";

// Lot E4 · Créer ou changer son mot de passe (facultatif) : d'abord un code reçu par courriel, puis le mot de passe.
export function MotDePasse() {
  const t = useTranslations("fidele.reglages.securite");
  const [etat, envoyer, enCours] = useActionState(actionMotDePasse, {
    etape: "debut",
  } as EtatMotDePasse);
  const CHAMP = "flex flex-col gap-1.5 text-small font-semibold text-foreground";

  if (etat.etape === "fait") {
    return (
      <p role="status" className="text-small text-success">
        {t("fait")}
      </p>
    );
  }
  if (etat.etape === "debut") {
    return (
      <form action={envoyer} className="flex flex-col gap-2">
        <input type="hidden" name="intention" value="code" />
        <p className="text-meta text-muted-foreground">{t("aide")}</p>
        <Button type="submit" variant="outline" disabled={enCours}>
          {enCours ? t("enCours") : t("recevoirCode")}
        </Button>
        {etat.erreur && (
          <p role="alert" className="text-small text-destructive">
            {t("erreurs.technique")}
          </p>
        )}
      </form>
    );
  }
  return (
    <form action={envoyer} className="flex flex-col gap-3">
      <input type="hidden" name="intention" value="motDePasse" />
      <p className="text-meta text-muted-foreground">{t("codeEnvoye")}</p>
      <label className={CHAMP}>
        {t("code")}
        <Input
          name="code"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
        />
      </label>
      <label className={CHAMP}>
        {t("nouveau")}
        <Input
          name="password"
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
        />
      </label>
      <label className={CHAMP}>
        {t("confirmation")}
        <Input
          name="confirmation"
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
        />
      </label>
      <Button type="submit" disabled={enCours}>
        {enCours ? t("enCours") : t("enregistrer")}
      </Button>
      {etat.erreur && (
        <p role="alert" className="text-small text-destructive">
          {t(`erreurs.${etat.erreur}`)}
        </p>
      )}
    </form>
  );
}
