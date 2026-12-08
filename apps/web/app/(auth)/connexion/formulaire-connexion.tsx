"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { PasswordInput } from "@kairo/ui/components/password-input";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { actionConnexion, type EtatConnexion } from "./actions";

// V02-07 · Le formulaire de connexion en deux étapes : le courriel, puis le code reçu.
// L'action s'exécute sur le serveur (Server Action) : ce composant ne voit jamais de session (cookies HttpOnly).
// Accessibilité : un libellé par champ, les erreurs reliées au champ (aria-describedby, aria-invalid) et annoncées
// (role="alert"), le focus placé sur le champ du code quand il apparaît, boutons de 44 px (h-button).

// etatInitial : la fin de l'inscription (V03-03) ouvre directement l'étape du code, avec le courriel saisi
type Props = {
  eglise: string;
  erreurInitiale?: "lien" | "fiche";
  etatInitial?: EtatConnexion;
  destination?: "/" | "/presence";
};

const ETAT_INITIAL: EtatConnexion = { etape: "courriel" };

export function FormulaireConnexion({
  eglise,
  erreurInitiale,
  etatInitial,
  destination = "/",
}: Props) {
  const t = useTranslations("auth.connexion");
  const [etat, envoyer, enCours] = useActionState(actionConnexion, etatInitial ?? ETAT_INITIAL);
  const champCode = useRef<HTMLInputElement>(null);

  // Le champ du code reçoit le focus quand il apparaît (et après un code refusé). Une fois connecté, le navigateur
  // charge l'accueil lui-même (voir actions.ts : pas de redirection depuis la Server Action).
  useEffect(() => {
    if (etat.etape === "code") champCode.current?.focus();
    if (etat.etape === "connecte") window.location.replace(destination);
  }, [etat, destination]);

  if (etat.etape === "connecte") {
    // Sans JavaScript (ou le temps du chargement) : un lien vers l'accueil
    return (
      <p role="status" className="text-center text-item text-foreground">
        <Link
          href={destination}
          className="font-semibold text-primary underline underline-offset-4"
        >
          {t("continuer")}
        </Link>
      </p>
    );
  }

  if (etat.etape === "courriel") {
    // Une erreur venue du lien du courriel (?erreur=…) ne s'affiche qu'avant la première tentative
    const erreur =
      etat.erreur === "courriel"
        ? t("erreurCourriel")
        : etat.erreur === "technique"
          ? t("erreurTechnique")
          : etat === ETAT_INITIAL && erreurInitiale === "lien"
            ? t("erreurLien")
            : etat === ETAT_INITIAL && erreurInitiale === "fiche"
              ? t("erreurFiche", { eglise })
              : null;
    return (
      <div className="flex flex-col gap-2">
        <form action={envoyer} className="flex flex-col gap-4" noValidate>
          <input type="hidden" name="intention" value="courriel" />
          <p className="text-center text-small text-muted-foreground">{t("aideCourriel")}</p>
          <label
            htmlFor="connexion-courriel"
            className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
          >
            {t("champCourriel")}
            <Input
              id="connexion-courriel"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              aria-invalid={etat.erreur === "courriel" || undefined}
              aria-describedby={erreur ? "connexion-erreur" : undefined}
            />
          </label>
          {erreur && (
            <p id="connexion-erreur" role="alert" className="text-small text-destructive">
              {erreur}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={enCours}>
            {enCours ? t("envoiEnCours") : t("boutonCourriel")}
          </Button>
          <p className="text-meta text-muted-foreground">{t("discretion")}</p>
        </form>
        {/* Lot E4 · Le mot de passe est FACULTATIF (créé dans « Moi » › Réglages) */}
        <form action={envoyer}>
          <input type="hidden" name="intention" value="modeMotDePasse" />
          <Button type="submit" variant="ghost" className="w-full" disabled={enCours}>
            {t("avecMotDePasse")}
          </Button>
        </form>
        <p className="text-center text-meta text-muted-foreground">{t("pasInscrit")}</p>
      </div>
    );
  }

  if (etat.etape === "motDePasse") {
    const erreur =
      etat.erreur === "identifiants"
        ? t("erreurIdentifiants")
        : etat.erreur === "fiche"
          ? t("erreurFiche", { eglise })
          : etat.erreur === "bloque"
            ? t("erreurBloque")
            : etat.erreur === "technique"
              ? t("erreurTechnique")
              : null;
    return (
      <div className="flex flex-col gap-4">
        <form action={envoyer} className="flex flex-col gap-4" noValidate>
          <input type="hidden" name="intention" value="motDePasse" />
          <p className="text-center text-small text-muted-foreground">{t("aideMotDePasse")}</p>
          <label
            htmlFor="connexion-courriel-mdp"
            className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
          >
            {/* Décision 35 · Le courriel OU le numéro de téléphone (une personne inscrite avec son numéro) */}
            {t("champIdentifiant")}
            <Input
              id="connexion-courriel-mdp"
              name="identifiant"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="connexion-mot-de-passe"
              className="text-small font-semibold text-foreground"
            >
              {t("champMotDePasse")}
            </label>
            <PasswordInput
              id="connexion-mot-de-passe"
              name="password"
              labelShow={t("afficher")}
              labelHide={t("masquer")}
              autoComplete="current-password"
              required
              aria-invalid={erreur !== null || undefined}
              aria-describedby={erreur ? "connexion-erreur-mdp" : undefined}
            />
          </div>
          {erreur && (
            <p id="connexion-erreur-mdp" role="alert" className="text-small text-destructive">
              {erreur}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={enCours}>
            {enCours ? t("verificationEnCours") : t("boutonMotDePasse")}
          </Button>
        </form>
        <form action={envoyer}>
          <input type="hidden" name="intention" value="retour" />
          <Button type="submit" variant="ghost" className="w-full" disabled={enCours}>
            {t("plutotUnCode")}
          </Button>
        </form>
        {/* Oublié : un code par courriel ouvre la session, puis Réglages ; sans courriel, l'accueil (décision 35) */}
        <details className="text-center">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-small font-semibold text-primary underline underline-offset-4">
            {t("oublie")}
          </summary>
          <p className="text-left text-small leading-normal text-muted-foreground">
            {t("oublieTexte")}
          </p>
        </details>
      </div>
    );
  }

  const erreurCode =
    etat.erreur === "code"
      ? t("erreurCode")
      : etat.erreur === "fiche"
        ? t("erreurFiche", { eglise })
        : etat.erreur === "bloque"
          ? t("erreurBloque")
          : etat.erreur === "technique"
            ? t("erreurTechnique")
            : null;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-bold text-foreground">{t("titreCode")}</h2>
      <p className="text-item leading-normal text-muted-foreground">
        {t("texteCode", { email: etat.email })}
      </p>
      <form action={envoyer} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="intention" value="code" />
        <input type="hidden" name="email" value={etat.email} />
        <label
          htmlFor="connexion-code"
          className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
        >
          {t("champCode")}
          <Input
            ref={champCode}
            id="connexion-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            aria-invalid={erreurCode !== null || undefined}
            aria-describedby={erreurCode ? "connexion-erreur-code" : "connexion-aide-code"}
          />
        </label>
        {erreurCode && (
          <p id="connexion-erreur-code" role="alert" className="text-small text-destructive">
            {erreurCode}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={enCours}>
          {enCours ? t("verificationEnCours") : t("boutonCode")}
        </Button>
      </form>
      <p id="connexion-aide-code" className="text-meta text-muted-foreground">
        {t("aideCode")}
      </p>
      <form action={envoyer}>
        <input type="hidden" name="intention" value="retour" />
        <Button type="submit" variant="ghost" className="w-full" disabled={enCours}>
          {t("autreCourriel")}
        </Button>
      </form>
    </div>
  );
}
