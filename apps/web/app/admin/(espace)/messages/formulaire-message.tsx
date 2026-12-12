"use client";

import { useAnnonceResultat } from "../../../../lib/ui/annonce-resultat";
import { MESSAGE_AGE_RANGES, MESSAGE_FORM_STATUSES, type MessageAgeRange } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { compterDestinataires, envoyerMessage, type EtatCompteur, type EtatEnvoi } from "./actions";

// V06-06 · Le formulaire « Nouveau message » : à chaque changement de public, la BASE recompte les destinataires (même
// fonction que l'envoi) ; le bouton dit à combien de personnes le message partira. L'identifiant du message vient de la
// page : un double clic ou un réseau qui reprend renvoie le même envoi, sans doublon (send_message).

export type Groupe = { valeur: string; nom: string; famille: "tribe" | "department" | null };

const CHAMP =
  "h-button w-full rounded-button border border-input bg-background px-3 text-small font-normal text-foreground";
const ZONE =
  "w-full rounded-field border border-input bg-background p-3 text-item font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring";
const AGES = Object.keys(MESSAGE_AGE_RANGES) as MessageAgeRange[];
// Les clés de traduction sont en camelCase (convention de fr.json) ; les valeurs du formulaire restent « 18-35 »…
const NOM_AGE: Record<MessageAgeRange, "de18a35" | "de36a59" | "plus60"> = {
  "18-35": "de18a35",
  "36-59": "de36a59",
  "60+": "plus60",
};

export function FormulaireMessage({ id, groupes }: { id: string; groupes: Groupe[] }) {
  const t = useTranslations("admin.messages");
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [compteur, setCompteur] = useState<EtatCompteur>({ etat: "pret" });
  const [calcul, demarrerCalcul] = useTransition();
  const [envoi, envoyer, enCours] = useActionState(envoyerMessage, { etat: "pret" } as EtatEnvoi);

  const recompter = useCallback(() => {
    const champs = formulaire.current;
    if (champs === null) return;
    const donnees = new FormData(champs);
    demarrerCalcul(async () => setCompteur(await compterDestinataires(donnees)));
  }, []);

  useEffect(recompter, [recompter]);
  useEffect(() => {
    if (envoi.etat === "envoye") {
      formulaire.current?.reset();
      recompter();
      router.refresh();
    }
  }, [envoi, recompter, router]);

  // Le bandeau de confirmation dit le succès ; un échec reste aussi sous le bouton
  const bandeau = useAnnonceResultat(
    envoi,
    envoi.etat === "envoye"
      ? { texte: t("envoye", { count: envoi.total }), erreur: false }
      : envoi.etat === "erreur"
        ? { texte: t(`erreurs.${envoi.erreur}`), erreur: true }
        : null,
  );

  const total = compteur.etat === "compte" ? compteur.total : null;
  const familles = [
    { famille: "tribe" as const, titre: t("groupes.tribus") },
    { famille: "department" as const, titre: t("groupes.departements") },
  ];

  return (
    <form ref={formulaire} action={envoyer} className="flex flex-col gap-3.5">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1.5 text-meta font-medium">
        {t("titre")}
        <Input name="titre" required maxLength={120} className="font-normal" />
      </label>
      <label className="flex flex-col gap-1.5 text-meta font-medium">
        {t("texte")}
        <textarea name="texte" required maxLength={5000} rows={5} className={ZONE} />
      </label>
      <fieldset className="flex flex-col gap-3 rounded-field border border-border p-4">
        <legend className="px-1 text-meta font-semibold">{t("destinataires")}</legend>
        <label className="flex flex-col gap-1.5 text-meta font-medium">
          {t("groupe")}
          <select
            name="groupe"
            className={CHAMP}
            onChange={recompter}
            defaultValue={groupes[0]?.valeur}
          >
            {groupes
              .filter((g) => g.famille === null)
              .map((g) => (
                <option key={g.valeur} value={g.valeur}>
                  {g.nom}
                </option>
              ))}
            {familles.map(({ famille, titre }) =>
              groupes.some((g) => g.famille === famille) ? (
                <optgroup key={famille} label={titre}>
                  {groupes
                    .filter((g) => g.famille === famille)
                    .map((g) => (
                      <option key={g.valeur} value={g.valeur}>
                        {g.nom}
                      </option>
                    ))}
                </optgroup>
              ) : null,
            )}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-meta font-medium">
            {t("statut")}
            <select name="statut" className={CHAMP} onChange={recompter} defaultValue="tous">
              <option value="tous">{t("tous")}</option>
              {MESSAGE_FORM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`statuts.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-meta font-medium">
            {t("sexe")}
            <select name="sexe" className={CHAMP} onChange={recompter} defaultValue="tous">
              <option value="tous">{t("tous")}</option>
              <option value="female">{t("femmes")}</option>
              <option value="male">{t("hommes")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-meta font-medium">
            {t("age")}
            <select name="age" className={CHAMP} onChange={recompter} defaultValue="tous">
              <option value="tous">{t("tous")}</option>
              {AGES.map((a) => (
                <option key={a} value={a}>
                  {t(`ages.${NOM_AGE[a]}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div aria-live="polite" className="flex flex-col gap-0.5 rounded-field bg-primary/10 p-3">
          {compteur.etat === "erreur" ? (
            <span className="text-small text-destructive">{t(`erreurs.${compteur.erreur}`)}</span>
          ) : (
            <>
              <span className="text-item font-bold text-brand-dark" data-testid="compteur">
                {total === null || calcul ? t("calcul") : t("compteur", { count: total })}
              </span>
              {compteur.etat === "compte" && !calcul && (
                // Sur le fond teinté du compteur : gris foncé, pour 4,5 : 1 au moins
                <span className="text-small text-zinc-700">
                  {t("canaux", {
                    application: compteur.parApplication,
                    courriel: compteur.parCourriel,
                  })}
                </span>
              )}
            </>
          )}
        </div>
        <p className="text-meta text-muted-foreground">{t("ageNote")}</p>
      </fieldset>
      <label className="flex min-h-11 items-center gap-3 text-small text-foreground">
        <input type="checkbox" name="accueil" value="oui" className="size-5 accent-primary" />
        {t("accueil")}
      </label>
      <Button
        type="submit"
        className="w-full"
        disabled={enCours || calcul || total === null || total === 0}
      >
        <Icon name="mail" aria-hidden="true" />
        {enCours ? t("enCours") : t("envoyer", { count: total ?? 0 })}
      </Button>
      {envoi.etat === "envoye" && !bandeau && (
        <p role="status" className="text-small text-success">
          {t("envoye", { count: envoi.total })}
        </p>
      )}
      {envoi.etat === "erreur" && (
        <p role="alert" className="text-small text-destructive">
          {t(`erreurs.${envoi.erreur}`)}
        </p>
      )}
      <p className="text-meta text-muted-foreground">{t("sansReponse")}</p>
    </form>
  );
}
