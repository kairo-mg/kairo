"use client";

import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState, useEffect } from "react";
import { actionConnexionAdmin, type EtatConnexionAdmin } from "./actions";

// V02-08 · Formulaire de connexion de l'administration (courriel et mot de passe). L'action s'exécute sur le serveur.
// Accessibilité : libellés, autocomplete (gestionnaires de mots de passe), erreur annoncée et reliée aux champs,
// boutons de 44 px.
const ETAT_INITIAL: EtatConnexionAdmin = { etape: "formulaire" };

export function FormulaireConnexionAdmin({ eglise }: { eglise: string }) {
  const t = useTranslations("admin.connexion");
  const [etat, envoyer, enCours] = useActionState(actionConnexionAdmin, ETAT_INITIAL);

  useEffect(() => {
    if (etat.etape === "connecte") window.location.replace("/admin");
  }, [etat]);

  if (etat.etape === "connecte") {
    return (
      <p role="status" className="text-item text-foreground">
        <Link href="/admin" className="font-semibold text-primary underline underline-offset-4">
          {t("continuer")}
        </Link>
      </p>
    );
  }

  const erreur =
    etat.erreur === "identifiants"
      ? t("erreurIdentifiants")
      : etat.erreur === "acces"
        ? t("erreurAcces", { eglise })
        : etat.erreur === "bloque"
          ? t("erreurBloque")
          : etat.erreur === "technique"
            ? t("erreurTechnique")
            : null;

  return (
    <form action={envoyer} className="flex flex-col gap-4" noValidate>
      <label
        htmlFor="admin-courriel"
        className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
      >
        {t("champCourriel")}
        <Input
          id="admin-courriel"
          name="email"
          type="email"
          autoComplete="username"
          required
          aria-invalid={erreur !== null || undefined}
          aria-describedby={erreur ? "admin-erreur" : undefined}
        />
      </label>
      <label
        htmlFor="admin-mot-de-passe"
        className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
      >
        {t("champMotDePasse")}
        <Input
          id="admin-mot-de-passe"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={erreur !== null || undefined}
          aria-describedby={erreur ? "admin-erreur" : undefined}
        />
      </label>
      {erreur && (
        <p id="admin-erreur" role="alert" className="text-small text-destructive">
          {erreur}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={enCours}>
        {enCours ? t("enCours") : t("bouton")}
      </Button>
    </form>
  );
}
