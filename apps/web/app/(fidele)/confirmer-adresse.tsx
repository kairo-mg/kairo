"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  confirmerAdresse,
  envoyerCodeConfirmation,
  type EtatConfirmation,
} from "./confirmer-adresse-actions";

// Lot E2 · Le bandeau discret de l'accueil après une connexion directe : « Confirmez votre adresse ». Un code est
// envoyé à l'adresse du compte, la personne le saisit ici ; le bandeau disparaît ensuite. Ton bienveillant (règle 16) :
// rien n'est bloqué, sauf l'envoi des annonces par courriel (Moi), tant que l'adresse n'est pas confirmée.
export function ConfirmerAdresse({ aConfirmer }: { aConfirmer: boolean }) {
  const t = useTranslations("fidele.accueil.confirmerAdresse");
  const [etat, setEtat] = useState<EtatConfirmation>("pret");
  const [enCours, demarrer] = useTransition();

  // Adresse déjà confirmée, et rien à dire : rien du tout
  if (!aConfirmer && etat !== "confirme") return null;

  if (etat === "confirme")
    return (
      <p
        role="status"
        className="rounded-card bg-primary/10 p-4 text-small font-semibold text-brand-dark"
      >
        {t("confirme")}
      </p>
    );

  return (
    <section
      aria-labelledby="confirmer-adresse"
      className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
    >
      <h2 id="confirmer-adresse" className="text-item font-semibold text-foreground">
        {t("titre")}
      </h2>
      <p className="text-small text-muted-foreground">{t("texte")}</p>
      {etat === "pret" || etat === "technique" || etat === "attendre" ? (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={enCours}
          onClick={() =>
            demarrer(async () => {
              setEtat(await envoyerCodeConfirmation());
            })
          }
        >
          {enCours ? t("envoi") : t("envoyer")}
        </Button>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          action={(formulaire) =>
            demarrer(async () => {
              setEtat(await confirmerAdresse(formulaire.get("code")));
            })
          }
        >
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-small font-semibold text-foreground">
            {t("code")}
            <Input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              required
            />
          </label>
          <Button type="submit" disabled={enCours}>
            {t("valider")}
          </Button>
        </form>
      )}
      {(etat === "envoye" ||
        etat === "attendre" ||
        etat === "code" ||
        etat === "bloque" ||
        etat === "technique") && (
        <p
          role={etat === "envoye" || etat === "attendre" ? "status" : "alert"}
          className={
            etat === "envoye" || etat === "attendre"
              ? "text-small text-muted-foreground"
              : "text-small text-destructive"
          }
        >
          {t(`messages.${etat}`)}
        </p>
      )}
    </section>
  );
}
