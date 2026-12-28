"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { actionActivation, type EtatActivation } from "./actions";

// V02-10 · Les trois étapes de l'activation. Les actions s'exécutent sur le serveur ; le jeton de l'invitation est
// renvoyé à chaque étape et revérifié par la base. Accessibilité : un libellé par champ, erreurs annoncées et reliées,
// focus sur le premier champ de chaque étape, la clé de la double authentification écrite en toutes lettres pour qui
// ne peut pas scanner.
const ETAT_INITIAL: EtatActivation = { etape: "motDePasse" };

type Props = { jeton: string; valable: boolean; bonjour: string | null };

export function FormulaireActivation({ jeton, valable, bonjour }: Props) {
  const t = useTranslations("admin.activation");
  const [etat, envoyer, enCours] = useActionState(actionActivation, ETAT_INITIAL);
  const premierChamp = useRef<HTMLInputElement>(null);
  useEffect(() => {
    premierChamp.current?.focus();
  }, [etat.etape]);

  const champ = "flex flex-col gap-1.5 text-small font-semibold text-foreground";
  const erreurCommune =
    "erreur" in etat && etat.erreur === "invitation"
      ? t("lienInvalide")
      : "erreur" in etat && etat.erreur === "technique"
        ? t("erreurTechnique")
        : null;

  if (etat.etape === "codes") {
    return (
      <section aria-labelledby="activation-codes" className="flex flex-col gap-4">
        <p className="text-meta font-bold uppercase tracking-wide text-brand-dark">
          {t("etapeCodes")}
        </p>
        <p className="text-item leading-normal text-muted-foreground">{t("texteCodes")}</p>
        <h2 id="activation-codes" className="text-title font-bold text-foreground">
          {t("listeCodes")}
        </h2>
        <ol className="grid grid-cols-2 gap-2 font-mono text-item text-foreground">
          {etat.codes.map((code) => (
            <li key={code} className="rounded-field bg-surface-muted/40 px-3 py-2">
              {code}
            </li>
          ))}
        </ol>
        {/* Un vrai chargement de page (et non une navigation interne) : la session à jour est relue partout */}
        <a
          href="/admin"
          data-touche="principal"
          className="inline-flex h-button items-center justify-center rounded-button bg-primary px-4 text-small font-medium text-primary-foreground"
        >
          {t("boutonFin")}
        </a>
      </section>
    );
  }

  if (etat.etape === "totp") {
    const erreur = etat.erreur === "code" ? t("erreurCode") : erreurCommune;
    return (
      <form action={envoyer} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="etape" value="totp" />
        <input type="hidden" name="jeton" value={jeton} />
        <p className="text-meta font-bold uppercase tracking-wide text-brand-dark">
          {t("etapeTotp")}
        </p>
        <p className="text-item leading-normal text-muted-foreground">
          {etat.qrCode ? t("texteTotp") : t("texteTotpExistant")}
        </p>
        {etat.qrCode && (
          <>
            {/* Le code QR est une image SVG fournie par Supabase Auth (adresse data:), jamais servie en ligne */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={etat.qrCode}
              alt={t("qr")}
              width={192}
              height={192}
              className="size-48 self-center bg-white"
            />
            <p className="text-small text-muted-foreground">
              {t("cleManuelle")}{" "}
              <code data-testid="cle-totp" className="break-all font-mono text-foreground">
                {etat.secret}
              </code>
            </p>
          </>
        )}
        <label htmlFor="activation-code" className={champ}>
          {t("champCode")}
          <Input
            ref={premierChamp}
            id="activation-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            aria-invalid={erreur !== null || undefined}
            aria-describedby={erreur ? "activation-erreur" : undefined}
          />
        </label>
        {erreur && (
          <p id="activation-erreur" role="alert" className="text-small text-destructive">
            {erreur}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={enCours}>
          {enCours ? t("enCours") : t("boutonCode")}
        </Button>
      </form>
    );
  }

  // Avant la première étape seulement : un lien utilisé, expiré, annulé ou trafiqué
  if (!valable && etat.erreur === undefined) {
    return (
      <p role="alert" className="text-item leading-normal text-foreground">
        {t("lienInvalide")}
      </p>
    );
  }

  const erreur =
    etat.erreur === "motDePasse"
      ? t("erreurMotDePasse")
      : etat.erreur === "confirmation"
        ? t("erreurConfirmation")
        : erreurCommune;
  return (
    <form action={envoyer} className="flex flex-col gap-4" noValidate>
      {bonjour && <p className="text-item leading-normal text-muted-foreground">{bonjour}</p>}
      <input type="hidden" name="etape" value="motDePasse" />
      <input type="hidden" name="jeton" value={jeton} />
      <p className="text-meta font-bold uppercase tracking-wide text-brand-dark">
        {t("etapeMotDePasse")}
      </p>
      <p className="text-item leading-normal text-muted-foreground">{t("texteMotDePasse")}</p>
      <label htmlFor="activation-mot-de-passe" className={champ}>
        {t("champMotDePasse")}
        <Input
          ref={premierChamp}
          id="activation-mot-de-passe"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          aria-invalid={etat.erreur === "motDePasse" || undefined}
          aria-describedby={erreur ? "activation-erreur" : undefined}
        />
      </label>
      <label htmlFor="activation-confirmation" className={champ}>
        {t("champConfirmation")}
        <Input
          id="activation-confirmation"
          name="confirmation"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={etat.erreur === "confirmation" || undefined}
          aria-describedby={erreur ? "activation-erreur" : undefined}
        />
      </label>
      {erreur && (
        <p id="activation-erreur" role="alert" className="text-small text-destructive">
          {erreur}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={enCours}>
        {enCours ? t("enCours") : t("boutonMotDePasse")}
      </Button>
    </form>
  );
}
