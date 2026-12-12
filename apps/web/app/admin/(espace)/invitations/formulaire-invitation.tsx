"use client";

import { useAnnonceResultat } from "../../../../lib/ui/annonce-resultat";
import { INVITABLE_ROLES } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useTransition } from "react";
import { annulerInvitation, inviter, type EtatInvitation } from "./actions";

// V02-09 · Formulaire d'invitation et bouton d'annulation. Après chaque action, le NAVIGATEUR recharge les données
// (router.refresh) : jamais de redirection depuis une Server Action (voir V02-07).
const ETAT_INITIAL: EtatInvitation = { etat: "pret" };
const CLE_DU_ROLE = { welcome: "welcome", media: "media", super_admin: "superAdmin" } as const;

export function FormulaireInvitation() {
  const t = useTranslations("admin.invitations");
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [etat, envoyer, enCours] = useActionState(inviter, ETAT_INITIAL);

  useEffect(() => {
    if (etat.etat === "envoyee") {
      formulaire.current?.reset();
      router.refresh();
    }
  }, [etat, router]);

  const message =
    etat.etat === "envoyee"
      ? { texte: t("succes", { email: etat.email }), erreur: false }
      : etat.etat === "erreur"
        ? {
            texte:
              etat.erreur === "formulaire"
                ? t("erreurFormulaire")
                : etat.erreur === "refus"
                  ? t("erreurRefus")
                  : t("erreurTechnique"),
            erreur: true,
          }
        : null;
  // Le bandeau de confirmation dit le succès ; un échec reste aussi au-dessus du bouton
  const bandeau = useAnnonceResultat(etat, message);
  const sousLeFormulaire = message !== null && (message.erreur || !bandeau) ? message : null;

  const champ = "flex flex-col gap-1.5 text-small font-semibold text-foreground";
  return (
    <form ref={formulaire} action={envoyer} className="grid gap-4 md:grid-cols-2" noValidate>
      <label htmlFor="invitation-prenom" className={champ}>
        {t("champPrenom")}
        <Input id="invitation-prenom" name="firstName" autoComplete="off" required />
      </label>
      <label htmlFor="invitation-nom" className={champ}>
        {t("champNom")}
        <Input id="invitation-nom" name="lastName" autoComplete="off" required />
      </label>
      <label htmlFor="invitation-courriel" className={champ}>
        {t("champCourriel")}
        <Input id="invitation-courriel" name="email" type="email" autoComplete="off" required />
      </label>
      <label htmlFor="invitation-role" className={champ}>
        {t("champRole")}
        <select
          id="invitation-role"
          name="role"
          required
          className="h-button w-full rounded-field border border-input bg-background px-3 text-copy text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {INVITABLE_ROLES.map((role) => (
            <option key={role} value={role}>
              {t(`roles.${CLE_DU_ROLE[role]}`)}
            </option>
          ))}
        </select>
      </label>
      {sousLeFormulaire && (
        <p
          role={sousLeFormulaire.erreur ? "alert" : "status"}
          className={`md:col-span-2 text-small ${sousLeFormulaire.erreur ? "text-destructive" : "text-success"}`}
        >
          {sousLeFormulaire.texte}
        </p>
      )}
      <div className="md:col-span-2">
        <Button type="submit" disabled={enCours}>
          {enCours ? t("enCours") : t("bouton")}
        </Button>
      </div>
    </form>
  );
}

export function BoutonAnnuler({ id, nom }: { id: string; nom: string }) {
  const t = useTranslations("admin.invitations");
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  return (
    <form
      action={(donnees) =>
        demarrer(async () => {
          await annulerInvitation(donnees);
          router.refresh();
        })
      }
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" disabled={enCours} aria-label={t("annuler", { nom })}>
        {t("annuler", { nom })}
      </Button>
    </form>
  );
}
