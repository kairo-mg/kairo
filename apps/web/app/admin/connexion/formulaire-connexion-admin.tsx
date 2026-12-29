"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { PasswordInput } from "@kairo/ui/components/password-input";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { actionConnexionAdmin, type EtatConnexionAdmin } from "./actions";

// V02-08, V02-11 · Le formulaire de connexion de l'administration : mot de passe, puis double authentification (code,
// code de secours, ou configuration d'un TOTP). Les actions s'exécutent sur le serveur.
// Toujours rendu au même endroit par la page : quand une étape modifie les cookies, Next.js recharge la page ; l'état
// (et les nouveaux codes de secours) doit survivre (leçon de V02-10).
// Accessibilité : libellés, autocomplete, erreurs annoncées et reliées, focus sur le premier champ de chaque étape.

// Lot V1b · « entete » : le titre de la page et ses avis, rendus ici pour suivre l'étiquette « Étape 1 sur 2 » comme sur
// la planche (l'étiquette au-dessus du titre) ; aux autres étapes, ils restent en tête.
type Props = { eglise: string; etatInitial: EtatConnexionAdmin; entete: ReactNode };
const sansAbonnement = () => () => {};

export function FormulaireConnexionAdmin({ eglise, etatInitial, entete }: Props) {
  const t = useTranslations("admin.connexion");
  const [etat, envoyer, enCours] = useActionState(actionConnexionAdmin, etatInitial);
  const premierChamp = useRef<HTMLInputElement>(null);
  // Vrai une fois React chargé : un envoi avant ce moment partirait sans l'action branchée. Exposé en data-pret, que les
  // tests de parcours attendent avant de remplir (le focus n'est pas un signal fiable sous WebKit).
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (etat.etape === "connecte") window.location.replace("/admin");
    else premierChamp.current?.focus();
  }, [etat]);

  const erreur = (() => {
    if (!("erreur" in etat) || etat.erreur === undefined) return null;
    switch (etat.erreur) {
      case "identifiants":
        return t("erreurIdentifiants");
      case "acces":
        return t("erreurAcces", { eglise });
      case "bloque":
        return t("erreurBloque");
      case "code":
        return t("erreurCode");
      case "secours":
        return t("erreurSecours");
      default:
        return t("erreurTechnique");
    }
  })();
  const alerte = erreur && (
    <p id="admin-erreur" role="alert" className="text-small text-destructive">
      {erreur}
    </p>
  );
  const decrit = erreur ? "admin-erreur" : undefined;
  const champ = "flex flex-col gap-1.5 text-small font-semibold text-foreground";
  const etapeLabel = (texte: string) => (
    <p className="text-meta font-bold tracking-widest text-brand-dark uppercase">{texte}</p>
  );
  const lienAction = (intention: string, texte: string): ReactNode => (
    <form action={envoyer}>
      <input type="hidden" name="intention" value={intention} />
      <Button type="submit" variant="link" className="h-auto px-0" disabled={enCours}>
        {texte}
      </Button>
    </form>
  );

  if (etat.etape === "connecte") {
    return (
      <>
        {entete}
        <p role="status" className="text-item text-foreground">
          <Link
            prefetch={false}
            href="/admin"
            className="font-semibold text-primary underline underline-offset-4"
          >
            {t("continuer")}
          </Link>
        </p>
      </>
    );
  }

  if (etat.etape === "codes") {
    return (
      <>
        {entete}
        <section aria-labelledby="admin-codes" className="flex flex-col gap-4">
          <h2 id="admin-codes" className="text-title font-bold text-foreground">
            {t("titreCodes")}
          </h2>
          <p className="text-item leading-normal text-muted-foreground">{t("texteCodes")}</p>
          <ol className="grid grid-cols-2 gap-2 font-mono text-item text-foreground">
            {etat.codes.map((code) => (
              <li key={code} className="rounded-field bg-surface-muted/40 px-3 py-2">
                {code}
              </li>
            ))}
          </ol>
          {/* Un vrai chargement : la session aal2 est relue partout */}
          <a
            href="/admin"
            data-touche="principal"
            className="inline-flex h-button items-center justify-center rounded-button bg-primary px-4 text-small font-medium text-primary-foreground"
          >
            {t("boutonFin")}
          </a>
        </section>
      </>
    );
  }

  if (etat.etape === "totp" || etat.etape === "secours") {
    const secours = etat.etape === "secours";
    return (
      <>
        {entete}
        <div className="flex flex-col gap-4">
          {etapeLabel(t("etape2"))}
          <h2 className="text-title font-bold text-foreground">
            {secours ? t("titreSecours") : t("titreCode")}
          </h2>
          <p className="text-item leading-normal text-muted-foreground">
            {secours ? t("texteSecours") : t("texteCode")}
          </p>
          <form action={envoyer} className="flex flex-col gap-4" noValidate>
            <input type="hidden" name="intention" value={secours ? "secours" : "code"} />
            <label htmlFor="admin-code" className={champ}>
              {secours ? t("champSecours") : t("champCode")}
              <Input
                ref={premierChamp}
                id="admin-code"
                name="code"
                inputMode={secours ? "text" : "numeric"}
                autoComplete="one-time-code"
                autoCapitalize={secours ? "characters" : undefined}
                maxLength={secours ? 20 : 7}
                required
                aria-invalid={erreur !== null || undefined}
                aria-describedby={decrit}
              />
            </label>
            {alerte}
            <Button type="submit" className="w-full" disabled={enCours}>
              {enCours ? t("enCours") : secours ? t("boutonSecours") : t("boutonCode")}
            </Button>
          </form>
          {secours
            ? lienAction("versCode", t("retourCode"))
            : lienAction("versSecours", t("lienSecours"))}
        </div>
      </>
    );
  }

  if (etat.etape === "inscrire" || etat.etape === "inscription") {
    return (
      <>
        {entete}
        <div className="flex flex-col gap-4">
          {etapeLabel(t("etape2"))}
          <h2 className="text-title font-bold text-foreground">{t("titreInscription")}</h2>
          <p className="text-item leading-normal text-muted-foreground">{t("texteInscription")}</p>
          {etat.etape === "inscrire" ? (
            <form action={envoyer} className="flex flex-col gap-4">
              <input type="hidden" name="intention" value="preparer" />
              {alerte}
              <Button type="submit" className="w-full" disabled={enCours}>
                {enCours ? t("enCours") : t("boutonPreparer")}
              </Button>
            </form>
          ) : (
            <form action={envoyer} className="flex flex-col gap-4" noValidate>
              <input type="hidden" name="intention" value="codeInscription" />
              {/* Le code QR est une image SVG fournie par Supabase Auth (adresse data:) */}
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
              <label htmlFor="admin-code-inscription" className={champ}>
                {t("champCode")}
                <Input
                  ref={premierChamp}
                  id="admin-code-inscription"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  required
                  aria-invalid={erreur !== null || undefined}
                  aria-describedby={decrit}
                />
              </label>
              {alerte}
              <Button type="submit" className="w-full" disabled={enCours}>
                {enCours ? t("enCours") : t("boutonCode")}
              </Button>
            </form>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {etapeLabel(t("etape1"))}
      {entete}
      <form
        action={envoyer}
        className="flex flex-col gap-4"
        noValidate
        data-pret={pret ? "oui" : undefined}
      >
        <input type="hidden" name="intention" value="motDePasse" />
        <label htmlFor="admin-courriel" className={champ}>
          {t("champCourriel")}
          <Input
            ref={premierChamp}
            id="admin-courriel"
            name="email"
            type="email"
            autoComplete="username"
            required
            aria-invalid={erreur !== null || undefined}
            aria-describedby={decrit}
          />
        </label>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="admin-mot-de-passe" className="text-small font-semibold text-foreground">
            {t("champMotDePasse")}
          </label>
          <PasswordInput
            id="admin-mot-de-passe"
            name="password"
            labelShow={t("afficher")}
            labelHide={t("masquer")}
            autoComplete="current-password"
            required
            aria-invalid={erreur !== null || undefined}
            aria-describedby={decrit}
          />
        </div>
        {alerte}
        <Button type="submit" className="w-full" disabled={enCours}>
          {enCours ? t("enCours") : t("bouton")}
        </Button>
      </form>
      {/* Oublié : le code par courriel ouvre l'espace fidèle (aal1), puis le code seul rouvre l'administration (lot E3)
          et « Mon compte » change le mot de passe */}
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-small font-semibold text-primary underline underline-offset-4">
          {t("oublie")}
        </summary>
        <p className="text-small leading-normal text-muted-foreground">{t("oublieTexte")}</p>
        <Link
          prefetch={false}
          href="/connexion"
          className="inline-flex min-h-11 items-center text-small font-semibold text-primary underline underline-offset-4"
        >
          {t("oublieLien")}
        </Link>
      </details>
    </>
  );
}
