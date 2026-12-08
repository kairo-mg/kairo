"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import {
  confirmerAdresse,
  envoyerCodeConfirmation,
  type EtatConfirmation,
} from "./confirmer-adresse-actions";

// Lot E2, déplacé au lot V1c (décision 34) · « Confirmer mon adresse », FACULTATIF, dans Moi > Réglages (plus sur
// l'accueil) : un code est envoyé à l'adresse du compte, la personne le saisit ici. Rien n'est bloqué, sauf l'envoi des
// annonces par courriel, tant que l'adresse n'est pas confirmée. Une ligne repliable des réglages : son en-tête vient de
// la page (`resume`, `classeResume`), le texte et le bouton s'ouvrent au toucher. Toujours monté : après le code juste,
// la page se recharge (session rafraîchie) et le composant garde son état « confirmé » pour afficher le merci.
export function ConfirmerAdresse({
  aConfirmer,
  resume,
  classeResume,
}: {
  aConfirmer: boolean;
  resume: ReactNode;
  classeResume: string;
}) {
  const t = useTranslations("fidele.accueil.confirmerAdresse");
  const [etat, setEtat] = useState<EtatConfirmation>("pret");
  const [enCours, demarrer] = useTransition();

  // Adresse déjà confirmée, et rien à dire : rien du tout
  if (!aConfirmer && etat !== "confirme") return null;

  if (etat === "confirme")
    return (
      <p
        role="status"
        className="bg-primary/10 px-3.5 py-4 text-small font-semibold text-brand-dark"
      >
        {t("confirme")}
      </p>
    );

  return (
    <details className="group">
      <summary className={classeResume}>{resume}</summary>
      <section aria-label={t("titre")} className="flex flex-col gap-3 px-3.5 pb-3.5">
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
    </details>
  );
}
