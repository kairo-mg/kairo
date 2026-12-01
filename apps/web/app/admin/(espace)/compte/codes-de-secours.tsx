"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { nouveauxCodesDeSecours, type EtatCodesDeSecours } from "./actions";

// Lot G2 · Une nouvelle série de codes de secours, après le code de l'application ; montrée UNE fois (l'ancienne ne
// marche plus). Le navigateur ne les garde nulle part : la personne les note ou les imprime.
export function CodesDeSecours() {
  const t = useTranslations("admin.compte.codes");
  const [etat, envoyer, enCours] = useActionState(nouveauxCodesDeSecours, {
    etat: "pret",
  } as EtatCodesDeSecours);
  if (etat.etat === "codes") {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="text-small text-success">
          {t("faits")}
        </p>
        <ol className="grid grid-cols-2 gap-2 rounded-card bg-muted p-4 font-mono text-item">
          {etat.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <p className="text-small text-muted-foreground">{t("noter")}</p>
      </div>
    );
  }
  return (
    <form action={envoyer} className="flex flex-col gap-3">
      <p className="text-small text-muted-foreground">{t("aide")}</p>
      <label className="flex flex-col gap-1.5 text-small font-semibold text-foreground">
        {t("code")}
        <Input
          name="code"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
        />
      </label>
      <Button type="submit" variant="outline" disabled={enCours} className="self-start">
        {enCours ? t("enCours") : t("bouton")}
      </Button>
      {etat.etat === "erreur" && (
        <p role="alert" className="text-small text-destructive">
          {t(`erreurs.${etat.erreur}`)}
        </p>
      )}
    </form>
  );
}
