"use client";

import { CONSENT_VERSION, MAX_ENFANTS, etapeFoyerSchema } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import { cn } from "@kairo/ui/lib/utils";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

// V03-05 · L'étape « Votre foyer » (planche « inscription », étape 3) : un interrupteur « Inscrire aussi mes enfants »,
// puis, par enfant, son prénom et sa date de naissance, et la case du consentement du parent, obligatoire dès qu'un
// enfant est listé. Validée avec le MÊME schéma que le serveur (etapeFoyerSchema). Écart voulu avec la planche : la date
// de naissance complète, pas l'année seule (l'âge d'autonomie se compte au jour près).

export type Enfant = { cle: number; prenom: string; naissance: string };
export type Foyer = { actif: boolean; enfants: Enfant[]; parental: boolean };
export const FOYER_VIDE: Foyer = { actif: false, enfants: [], parental: false };

// Ce qui part au serveur : rien si l'interrupteur est éteint
export function foyerAEnvoyer(foyer: Foyer) {
  const enfants = foyer.actif
    ? foyer.enfants.map((e) => ({ prenom: e.prenom, naissance: e.naissance }))
    : [];
  return { enfants, consentementParental: enfants.length > 0 && foyer.parental ? "oui" : "" };
}

type Erreurs = {
  enfants: Record<number, { prenom?: string; naissance?: string }>;
  parental?: string;
};

export function EtapeFoyer({
  foyer,
  onChange,
  onContinuer,
}: {
  foyer: Foyer;
  onChange: (foyer: Foyer) => void;
  onContinuer: () => void;
}) {
  const t = useTranslations("fidele.inscription");
  const [erreurs, setErreurs] = useState<Erreurs>({ enfants: {} });

  const changerEnfant = (cle: number, champ: "prenom" | "naissance", valeur: string) =>
    onChange({
      ...foyer,
      enfants: foyer.enfants.map((e) => (e.cle === cle ? { ...e, [champ]: valeur } : e)),
    });
  const ajouter = () =>
    onChange({
      ...foyer,
      enfants: [
        ...foyer.enfants,
        { cle: Math.max(0, ...foyer.enfants.map((e) => e.cle)) + 1, prenom: "", naissance: "" },
      ],
    });
  const basculer = () => {
    const actif = !foyer.actif;
    onChange({
      ...foyer,
      actif,
      // Allumer l'interrupteur ouvre directement un premier enfant à remplir
      enfants:
        actif && foyer.enfants.length === 0
          ? [{ cle: 1, prenom: "", naissance: "" }]
          : foyer.enfants,
    });
    setErreurs({ enfants: {} });
  };

  function continuer() {
    const r = etapeFoyerSchema.safeParse(foyerAEnvoyer(foyer));
    if (r.success) {
      setErreurs({ enfants: {} });
      onContinuer();
      return;
    }
    const trouvees: Erreurs = { enfants: {} };
    for (const issue of r.error.issues) {
      if (issue.path[0] === "consentementParental") trouvees.parental = t("foyer.erreurParental");
      if (issue.path[0] === "enfants" && typeof issue.path[1] === "number") {
        const enfant = foyer.enfants[issue.path[1]];
        if (enfant === undefined) continue;
        const champ = issue.path[2] === "prenom" ? "prenom" : "naissance";
        const message =
          champ === "prenom"
            ? t("foyer.erreurPrenom")
            : issue.message === "autonome"
              ? t("foyer.erreurAutonome")
              : t("foyer.erreurNaissance");
        trouvees.enfants[enfant.cle] = { ...trouvees.enfants[enfant.cle], [champ]: message };
      }
    }
    setErreurs(trouvees);
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        continuer();
      }}
    >
      <div className="flex items-center gap-3 rounded-card border border-card-line bg-card px-4 py-3">
        <span className="flex flex-1 flex-col gap-0.5">
          <span id="foyer-interrupteur" className="text-item font-semibold text-foreground">
            {t("foyer.interrupteur")}
          </span>
          <span className="text-small text-muted-foreground">{t("foyer.interrupteurAide")}</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={foyer.actif}
          aria-labelledby="foyer-interrupteur"
          onClick={basculer}
          className="flex h-11 w-14 shrink-0 items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span
            className={cn(
              "flex h-7 w-12 items-center rounded-full p-0.5 transition-colors",
              foyer.actif ? "justify-end bg-primary" : "justify-start bg-secondary",
            )}
          >
            <span className="size-6 rounded-full bg-card shadow-sm" />
          </span>
        </button>
      </div>

      {foyer.actif ? (
        <div className="flex flex-col gap-2.5">
          {foyer.enfants.map((enfant, i) => {
            const erreur = erreurs.enfants[enfant.cle];
            return (
              <fieldset
                key={enfant.cle}
                className="flex flex-col gap-2 rounded-card border border-card-line bg-card p-3"
              >
                <legend className="sr-only">{t("foyer.enfant", { n: i + 1 })}</legend>
                <div className="flex items-end gap-2">
                  <Champ
                    id={`enfant-${enfant.cle}-prenom`}
                    libelle={t("foyer.prenom")}
                    majuscule
                    valeur={enfant.prenom}
                    erreur={erreur?.prenom}
                    onChange={(v) => changerEnfant(enfant.cle, "prenom", v)}
                  />
                  <button
                    type="button"
                    aria-label={t("foyer.retirer", { n: i + 1 })}
                    onClick={() =>
                      onChange({
                        ...foyer,
                        enfants: foyer.enfants.filter((e) => e.cle !== enfant.cle),
                      })
                    }
                    data-touche="contour"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-button border border-border text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Icon name="trash" className="size-5" />
                  </button>
                </div>
                {/* Une ligne entière évite de tronquer le sélecteur de date natif sur un petit écran. */}
                <Champ
                  id={`enfant-${enfant.cle}-naissance`}
                  type="date"
                  libelle={t("foyer.naissance")}
                  valeur={enfant.naissance}
                  erreur={erreur?.naissance}
                  onChange={(v) => changerEnfant(enfant.cle, "naissance", v)}
                />
                {erreur?.prenom && (
                  <Erreur id={`erreur-enfant-${enfant.cle}-prenom`}>{erreur.prenom}</Erreur>
                )}
                {erreur?.naissance && (
                  <Erreur id={`erreur-enfant-${enfant.cle}-naissance`}>{erreur.naissance}</Erreur>
                )}
              </fieldset>
            );
          })}
          {foyer.enfants.length < MAX_ENFANTS ? (
            <Button type="button" variant="outline" className="w-full" onClick={ajouter}>
              <Icon name="plus" className="size-5" />
              {t("foyer.ajouter")}
            </Button>
          ) : (
            <p className="text-small text-muted-foreground">{t("foyer.maximum")}</p>
          )}
          <p className="text-meta text-muted-foreground">{t("foyer.nomAide")}</p>
          {foyer.enfants.length > 0 && (
            <>
              <label className="flex items-start gap-3 text-item text-foreground">
                <input
                  type="checkbox"
                  checked={foyer.parental}
                  onChange={(e) => {
                    onChange({ ...foyer, parental: e.target.checked });
                    setErreurs((x) => ({ ...x, parental: undefined }));
                  }}
                  aria-describedby={erreurs.parental ? "erreur-parental" : undefined}
                  className="mt-0.5 size-5 shrink-0 accent-primary"
                />
                {t(`consentementParental.${CONSENT_VERSION}`)}
              </label>
              {erreurs.parental && <Erreur id="erreur-parental">{erreurs.parental}</Erreur>}
            </>
          )}
        </div>
      ) : (
        <p className="text-small text-muted-foreground">{t("foyer.plusTard")}</p>
      )}
      <Button type="submit" className="w-full">
        {t("foyer.continuer")}
      </Button>
    </form>
  );
}

function Erreur({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-small text-destructive">
      {children}
    </p>
  );
}

function Champ(props: {
  id: string;
  libelle: string;
  // Lot P7 · P7-02 : une majuscule au début du prénom, sur le clavier du téléphone
  majuscule?: boolean;
  valeur: string;
  onChange: (v: string) => void;
  erreur?: string;
  type?: string;
}) {
  return (
    <label
      htmlFor={props.id}
      className="flex min-w-0 flex-1 flex-col gap-1.5 text-small font-semibold text-foreground"
    >
      {props.libelle}
      <Input
        id={props.id}
        type={props.type ?? "text"}
        {...(props.majuscule ? { autoCapitalize: "words", autoComplete: "off" } : {})}
        value={props.valeur}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={props.erreur !== undefined || undefined}
        aria-describedby={props.erreur ? `erreur-${props.id}` : undefined}
      />
    </label>
  );
}
