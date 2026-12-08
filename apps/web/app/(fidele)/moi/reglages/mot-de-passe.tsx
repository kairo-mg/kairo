"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { actionMotDePasse, type EtatMotDePasse } from "./securite-actions";

// Lot E4, revu par la décision 35 · Le mot de passe (facultatif), pour se connecter avec son courriel OU son numéro :
// le premier se crée directement ; un mot de passe déjà choisi se change avec l'ancien ; oublié, un code par courriel
// (s'il y a un vrai courriel), sinon l'accueil aide.
export function MotDePasse({ choisi, avecCourriel }: { choisi: boolean; avecCourriel: boolean }) {
  const t = useTranslations("fidele.reglages.securite");
  const [etat, envoyer, enCours] = useActionState(actionMotDePasse, {
    etape: "debut",
  } as EtatMotDePasse);
  const CHAMP = "flex flex-col gap-1.5 text-small font-semibold text-foreground";
  const nouveaux = (
    <>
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
    </>
  );
  const erreur = etat.etape !== "fait" && etat.erreur && (
    <p role="alert" className="text-small text-destructive">
      {t(`erreurs.${etat.erreur}`)}
    </p>
  );

  if (etat.etape === "fait") {
    return (
      <p role="status" className="text-small text-success">
        {t("fait")}
      </p>
    );
  }
  if (etat.etape === "code") {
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
        {nouveaux}
        <Button type="submit" disabled={enCours}>
          {enCours ? t("enCours") : t("enregistrer")}
        </Button>
        {erreur}
      </form>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <form action={envoyer} className="flex flex-col gap-3">
        <input type="hidden" name="intention" value={choisi ? "changer" : "creer"} />
        <p className="text-meta text-muted-foreground">{t(choisi ? "aideChanger" : "aide")}</p>
        {choisi && (
          <label className={CHAMP}>
            {t("actuel")}
            <Input name="actuel" type="password" required autoComplete="current-password" />
          </label>
        )}
        {nouveaux}
        <Button type="submit" disabled={enCours}>
          {enCours ? t("enCours") : t("enregistrer")}
        </Button>
        {erreur}
      </form>
      {choisi &&
        (avecCourriel ? (
          <form action={envoyer}>
            <input type="hidden" name="intention" value="code" />
            <Button type="submit" variant="outline" className="w-full" disabled={enCours}>
              {t("oublieCode")}
            </Button>
          </form>
        ) : (
          <p className="text-meta text-muted-foreground">{t("oublieAccueil")}</p>
        ))}
    </div>
  );
}
