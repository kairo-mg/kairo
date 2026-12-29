"use client";

import { CONSENT_VERSION, HEARD_FROM, etapeIdentiteSchema } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import { cn } from "@kairo/ui/lib/utils";
import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { FormulaireConnexion } from "../(auth)/connexion/formulaire-connexion";
import { beginRegistration, inscrire, type EtatInscription } from "./actions";
import { EtapeFoyer, FOYER_VIDE, foyerAEnvoyer, type Foyer } from "./etape-foyer";
import { InstallPrompt } from "./install-prompt";
import { Etapes } from "./etapes";

// V03-02 · Le parcours en étapes : « Votre fiche », « Votre foyer » (V03-05, les enfants), puis « Vos données »
// (consentement). Les réponses restent dans le
// navigateur (état React, jamais dans le stockage du navigateur) ; elles ne partent au serveur qu'avec le consentement,
// qui revalide tout avec les MÊMES schémas (packages/core). Bouton retour en haut de chaque étape.
// V03-03 · À la fin, avec un courriel : « Vérifiez vos courriels » et le code de connexion, que le courriel soit nouveau
// ou déjà connu (même écran). Accessibilité : le titre de chaque étape reçoit le focus ; les erreurs sont reliées à leur
// champ et annoncées ; boutons de 44 px.

type Champ = "prenom" | "nom" | "sexe" | "contact" | "naissance" | "connu" | "autreEglise";
type Saisie = {
  prenom: string;
  nom: string;
  sexe: "" | "male" | "female";
  contact: string;
  naissance: string;
  connu: string;
  autre: "non" | "oui";
  intention: "" | "passing" | "joining";
};
const VIDE: Saisie = {
  prenom: "",
  nom: "",
  sexe: "",
  contact: "",
  naissance: "",
  connu: "",
  autre: "non",
  intention: "",
};
const ETAT_INITIAL: EtatInscription = { etat: "saisie" };
// Les valeurs de la base (heard_from) et leurs clés de traduction (camelCase, convention de fr.json)
const CLE_CONNU = {
  friend: "friend",
  family: "family",
  social: "social",
  passing_by: "passingBy",
  event: "event",
  other: "other",
} as const satisfies Record<(typeof HEARD_FROM)[number], string>;

const sansAbonnement = () => () => {};

const autreEglise = (s: Saisie) => (s.autre === "non" ? "none" : s.intention);

export function Parcours({
  eglise,
  invitedEmail,
  serviceEntry = false,
  retour = "/entree",
}: {
  eglise: string;
  invitedEmail?: string;
  serviceEntry?: boolean;
  // Décision 36 · Par le QR imprimé, le retour mène à la page du code
  retour?: string;
}) {
  const t = useTranslations("fidele.inscription");
  const [etape, setEtape] = useState<"fiche" | "foyer" | "donnees">("fiche");
  const [foyer, setFoyer] = useState<Foyer>(FOYER_VIDE);
  const [saisie, setSaisie] = useState<Saisie>({ ...VIDE, contact: invitedEmail ?? "" });
  const [erreurs, setErreurs] = useState<Partial<Record<Champ, string>>>({});
  const [presentChildren, setPresentChildren] = useState<Set<number>>(new Set());
  const [accepte, setAccepte] = useState(false);
  const [refusConsentement, setRefusConsentement] = useState(false);
  const [etat, envoyer, enCours] = useActionState(inscrire, ETAT_INITIAL);
  const titre = useRef<HTMLHeadingElement>(null);
  // Vrai une fois React chargé. Avant, les champs de « Votre fiche » restent désactivés : sinon une saisie serait effacée
  // à l'hydratation (champs pilotés par React), et « Continuer » enverrait le formulaire au navigateur, qui rechargerait
  // la page avec les réponses (nom, courriel ou téléphone) dans son adresse.
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (serviceEntry)
      startTransition(() => {
        void beginRegistration();
      });
  }, [serviceEntry]);

  // Lot E2 · Connexion directe : la session est ouverte, le navigateur charge l'espace du fidèle (pas de redirect()
  // dans l'action : la page suivante doit être chargée avec l'adresse de la communauté, comme après un code)
  useEffect(() => {
    if (etat.etat === "connecte") window.location.replace("/");
  }, [etat.etat]);

  // Le titre de l'étape reçoit le focus quand l'étape change (lecteurs d'écran)
  useEffect(() => {
    titre.current?.focus();
  }, [etape, etat.etat]);

  const changer = <K extends keyof Saisie>(cle: K, valeur: Saisie[K]) =>
    setSaisie((s) => ({ ...s, [cle]: valeur }));

  const messages: Record<Champ, Record<string, string>> = {
    prenom: { _: t("fiche.erreurNom") },
    nom: { _: t("fiche.erreurNom") },
    sexe: { _: t("fiche.erreurSexe") },
    contact: { _: t("fiche.erreurContact") },
    naissance: { _: t("fiche.erreurNaissance"), mineur: t("fiche.erreurMineur") },
    connu: { _: t("fiche.erreurConnu") },
    autreEglise: { _: t("fiche.erreurAutre") },
  };

  function continuer() {
    const r = etapeIdentiteSchema.safeParse({ ...saisie, autreEglise: autreEglise(saisie) });
    if (r.success) {
      setErreurs({});
      setEtape("foyer");
      return;
    }
    const trouvees: Partial<Record<Champ, string>> = {};
    for (const issue of r.error.issues) {
      const champ = issue.path[0] as Champ;
      trouvees[champ] ??= messages[champ]?.[issue.message] ?? messages[champ]?._;
    }
    setErreurs(trouvees);
  }

  if (etat.etat === "validation")
    return (
      <div role="status" className="flex flex-col gap-4 pt-10">
        <h1 className="text-display font-bold">{t("validation.title")}</h1>
        <p className="text-item text-muted-foreground">{t("validation.text")}</p>
        <InstallPrompt />
      </div>
    );

  if (etat.etat === "connecte")
    return (
      <div role="status" className="flex flex-col gap-4 pt-16">
        <h1 className="text-display font-extrabold text-foreground">
          {t("fin.titreConnecte", { prenom: saisie.prenom.trim() })}
        </h1>
        <p className="text-item leading-normal text-muted-foreground">
          {t("fin.texteConnecte", { eglise })}
        </p>
        <Link
          href="/"
          className="text-item font-semibold text-primary underline underline-offset-4"
        >
          {t("fin.continuer")}
        </Link>
      </div>
    );

  if (etat.etat === "courriel") {
    return (
      <>
        <h1
          ref={titre}
          tabIndex={-1}
          className="pt-10 text-display font-extrabold text-foreground outline-none"
        >
          {t("fin.titreCourriel")}
        </h1>
        <p className="text-item leading-normal text-muted-foreground">
          {t("fin.texteCourriel", { prenom: saisie.prenom.trim(), eglise })}
        </p>
        {etat.presence && (
          <p role="status" className="text-item text-muted-foreground">
            {t(`presence.${etat.presence}`)}
          </p>
        )}
        <FormulaireConnexion eglise={eglise} etatInitial={{ etape: "code", email: etat.email }} />
        <InstallPrompt />
      </>
    );
  }
  // Décision 35 · Ce numéro a déjà un compte : se connecter avec son mot de passe, ou voir l'accueil
  if (etat.etat === "telephoneConnu") {
    return (
      <div className="flex flex-col gap-4.5 pt-16">
        <h1
          ref={titre}
          tabIndex={-1}
          className="text-display font-extrabold text-foreground outline-none"
        >
          {t("fin.titreTelephoneConnu")}
        </h1>
        <p className="text-item leading-normal text-muted-foreground">
          {t("fin.texteTelephoneConnu")}
        </p>
        <Link
          href="/connexion"
          data-touche="principal"
          className="inline-flex h-button items-center justify-center rounded-button bg-primary px-4 text-copy font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {t("fin.seConnecter")}
        </Link>
      </div>
    );
  }
  // Décision 36 · Par le QR imprimé : la demande attend l'accueil
  if (etat.etat === "demande") {
    return (
      <div role="status" className="flex flex-col gap-4.5 pt-16">
        <span className="flex size-20 items-center justify-center self-center rounded-full bg-primary text-primary-foreground">
          <Icon name="check" className="size-10" />
        </span>
        <h1
          ref={titre}
          tabIndex={-1}
          className="text-center text-display font-extrabold break-words text-foreground outline-none"
        >
          {t("fin.titreDemande", { prenom: saisie.prenom.trim() })}
        </h1>
        <p className="text-center text-item leading-normal text-muted-foreground">
          {t("fin.texteDemande", { eglise })}{" "}
          {etat.avecCourriel ? t("fin.suiteDemandeCourriel") : t("fin.suiteDemandeTelephone")}
        </p>
      </div>
    );
  }
  if (etat.etat === "sansCourriel") {
    return (
      <div className="flex flex-col gap-4.5 pt-16">
        <span className="flex size-20 items-center justify-center self-center rounded-full bg-primary text-primary-foreground">
          <Icon name="check" className="size-10" />
        </span>
        <h1
          ref={titre}
          tabIndex={-1}
          className="text-center text-display font-extrabold text-foreground outline-none"
        >
          {t("fin.titreSansCourriel", { prenom: saisie.prenom.trim() })}
        </h1>
        <p className="text-center text-item leading-normal text-muted-foreground">
          {t("fin.texteSansCourriel")}
          {etat.presence && <> {t(`presence.${etat.presence}`)}</>}
        </p>
        <InstallPrompt />
      </div>
    );
  }

  const n = etape === "fiche" ? 2 : etape === "foyer" ? 3 : 4;
  const enTete = (
    <div className="flex items-center justify-between">
      {etape === "fiche" ? (
        <Link href={retour} aria-label={t("retour")} className={BOUTON_ICONE}>
          <Icon name="chevron-left" className="size-5" />
        </Link>
      ) : (
        <button
          type="button"
          aria-label={t("retour")}
          onClick={() => setEtape(etape === "donnees" ? "foyer" : "fiche")}
          className={BOUTON_ICONE}
        >
          <Icon name="chevron-left" className="size-5" />
        </button>
      )}
      <Etapes n={n} libelle={t("etape", { n, total: 4 })} />
      <span className="size-11" />
    </div>
  );
  const titreEtape = (texte: string) => (
    <h1
      ref={titre}
      tabIndex={-1}
      className="text-display font-extrabold text-foreground outline-none"
    >
      {texte}
    </h1>
  );

  if (etape === "fiche") {
    return (
      <>
        {enTete}
        {titreEtape(t("fiche.titre"))}
        <form
          noValidate
          data-pret={pret ? "oui" : undefined}
          onSubmit={(e) => {
            e.preventDefault();
            continuer();
          }}
        >
          <fieldset disabled={!pret} className="flex min-w-0 flex-col gap-4">
            <div className="flex gap-2.5">
              <ChampTexte
                id="prenom"
                libelle={t("fiche.prenom")}
                erreur={erreurs.prenom}
                autoComplete="given-name"
                clavier={CLAVIER_NOM}
                valeur={saisie.prenom}
                onChange={(v) => changer("prenom", v)}
              />
              <ChampTexte
                id="nom"
                libelle={t("fiche.nom")}
                erreur={erreurs.nom}
                autoComplete="family-name"
                clavier={CLAVIER_NOM}
                valeur={saisie.nom}
                onChange={(v) => changer("nom", v)}
              />
            </div>
            {(erreurs.prenom ?? erreurs.nom) && (
              <Erreur id="erreur-nom">{erreurs.prenom ?? erreurs.nom}</Erreur>
            )}

            <fieldset className="flex flex-col gap-1.5" aria-describedby="aide-sexe">
              <legend className="pb-1.5 text-small font-semibold text-foreground">
                {t("fiche.sexe")}
              </legend>
              <div className="grid grid-cols-2 gap-1 rounded-button bg-secondary p-1">
                {(["female", "male"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={saisie.sexe === v}
                    onClick={() => changer("sexe", v)}
                    className={cn(
                      "h-button rounded-button text-small font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      saisie.sexe === v
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground",
                    )}
                  >
                    {v === "female" ? t("fiche.femme") : t("fiche.homme")}
                  </button>
                ))}
              </div>
              <p id="aide-sexe" className="text-meta text-muted-foreground">
                {t("fiche.sexeAide")}
              </p>
              {erreurs.sexe && <Erreur id="erreur-sexe">{erreurs.sexe}</Erreur>}
            </fieldset>

            <ChampTexte
              id="contact"
              libelle={t("fiche.contact")}
              erreur={erreurs.contact}
              aide={t("fiche.contactAide")}
              autoComplete="email"
              clavier={CLAVIER_CONTACT}
              valeur={saisie.contact}
              onChange={(v) => changer("contact", v)}
            />
            <ChampTexte
              id="naissance"
              type="date"
              libelle={t("fiche.naissance")}
              erreur={erreurs.naissance}
              autoComplete="bday"
              valeur={saisie.naissance}
              onChange={(v) => changer("naissance", v)}
            />

            <label
              htmlFor="connu"
              className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
            >
              {t("fiche.connu")}
              <select
                id="connu"
                value={saisie.connu}
                onChange={(e) => changer("connu", e.target.value)}
                aria-invalid={erreurs.connu !== undefined || undefined}
                aria-describedby={erreurs.connu ? "erreur-connu" : undefined}
                className={CHAMP_LISTE}
              >
                <option value="" disabled>
                  {t("fiche.choisir")}
                </option>
                {HEARD_FROM.map((k) => (
                  <option key={k} value={k}>
                    {t(`fiche.connuOptions.${CLE_CONNU[k]}`)}
                  </option>
                ))}
              </select>
            </label>
            {erreurs.connu && <Erreur id="erreur-connu">{erreurs.connu}</Erreur>}

            <label
              htmlFor="autre"
              className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
            >
              {t("fiche.autre", { communaute: eglise })}
              <select
                id="autre"
                value={saisie.autre}
                onChange={(e) => changer("autre", e.target.value === "oui" ? "oui" : "non")}
                className={CHAMP_LISTE}
              >
                <option value="non">{t("fiche.autreNon")}</option>
                <option value="oui">{t("fiche.autreOui")}</option>
              </select>
            </label>
            {saisie.autre === "oui" && (
              <fieldset className="flex flex-col gap-2.5 rounded-card border border-border px-4 py-3.5">
                <legend className="px-1 text-item font-semibold text-foreground">
                  {t("fiche.aujourdhui")}
                </legend>
                {(["passing", "joining"] as const).map((v) => (
                  <label
                    key={v}
                    className="flex min-h-11 items-center gap-3 text-item text-foreground"
                  >
                    <input
                      type="radio"
                      name="intention"
                      value={v}
                      checked={saisie.intention === v}
                      onChange={() => changer("intention", v)}
                      className="size-5 accent-primary"
                    />
                    {v === "passing" ? t("fiche.passing") : t("fiche.joining")}
                  </label>
                ))}
                {saisie.intention !== "" && (
                  <p className="text-meta text-muted-foreground">
                    {saisie.intention === "passing"
                      ? t("fiche.passingAide")
                      : t("fiche.joiningAide")}
                  </p>
                )}
                {erreurs.autreEglise && <Erreur id="erreur-autre">{erreurs.autreEglise}</Erreur>}
              </fieldset>
            )}
            <Button type="submit" className="w-full">
              {t("fiche.continuer")}
            </Button>
          </fieldset>
        </form>
      </>
    );
  }

  if (etape === "foyer") {
    return (
      <>
        {enTete}
        {titreEtape(t("foyer.titre"))}
        <EtapeFoyer
          foyer={foyer}
          onChange={(value) => {
            setFoyer(value);
            setPresentChildren(new Set());
          }}
          onContinuer={() => setEtape("donnees")}
        />
      </>
    );
  }

  const envoi = foyerAEnvoyer(foyer);
  const erreurServeur =
    etat.etat === "saisie" && etat.erreur !== undefined ? t(`erreurs.${etat.erreur}`) : null;
  return (
    <>
      {enTete}
      {titreEtape(t("donnees.titre"))}
      <section className="flex flex-col gap-2.5 rounded-card border border-card-line bg-card p-4">
        <h2 className="text-item font-semibold text-foreground">{t("donnees.carteTitre")}</h2>
        <p className="text-small leading-normal text-muted-foreground">
          {t(`consentement.${CONSENT_VERSION}`)}
        </p>
        {/* Nouvel onglet : la saisie en cours n'est pas perdue pendant la lecture */}
        <a
          href="/confidentialite"
          target="_blank"
          rel="noopener"
          className="inline-flex min-h-11 items-center self-start text-small font-semibold text-primary underline underline-offset-4"
        >
          {t("donnees.politique")}
          <span className="sr-only"> {t("donnees.nouvelOnglet")}</span>
        </a>
      </section>
      <form
        action={envoyer}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          if (!accepte) {
            e.preventDefault();
            setRefusConsentement(true);
          }
        }}
      >
        <input type="hidden" name="prenom" value={saisie.prenom} />
        <input type="hidden" name="nom" value={saisie.nom} />
        <input type="hidden" name="sexe" value={saisie.sexe} />
        <input type="hidden" name="contact" value={saisie.contact} />
        <input type="hidden" name="naissance" value={saisie.naissance} />
        <input type="hidden" name="connu" value={saisie.connu} />
        <input type="hidden" name="autreEglise" value={autreEglise(saisie)} />
        <input type="hidden" name="version" value={CONSENT_VERSION} />
        <input
          type="hidden"
          name="enfants"
          value={JSON.stringify(
            envoi.enfants.map((child, index) => ({
              ...child,
              ...(serviceEntry ? { present: presentChildren.has(index) } : {}),
            })),
          )}
        />
        {serviceEntry && envoi.enfants.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-item font-semibold">{t("presence.children")}</legend>
            {envoi.enfants.map((child, index) => (
              <label key={index} className="flex min-h-11 items-center gap-2 text-small">
                <input
                  type="checkbox"
                  checked={presentChildren.has(index)}
                  onChange={(event) =>
                    setPresentChildren((previous) => {
                      const next = new Set(previous);
                      if (event.target.checked) next.add(index);
                      else next.delete(index);
                      return next;
                    })
                  }
                />
                {t("presence.child", { name: child.prenom })}
              </label>
            ))}
          </fieldset>
        )}
        <input type="hidden" name="consentementParental" value={envoi.consentementParental} />
        <label className="flex items-start gap-3 text-item text-foreground">
          <input
            type="checkbox"
            name="consentement"
            value="oui"
            checked={accepte}
            onChange={(e) => {
              setAccepte(e.target.checked);
              setRefusConsentement(false);
            }}
            aria-describedby={refusConsentement ? "erreur-consentement" : undefined}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          {t("donnees.accepter", { eglise })}
        </label>
        {refusConsentement && (
          <Erreur id="erreur-consentement">{t("donnees.erreurAccepter")}</Erreur>
        )}
        {erreurServeur && <Erreur id="erreur-inscription">{erreurServeur}</Erreur>}
        <Button type="submit" className="w-full" disabled={enCours}>
          {enCours ? t("donnees.enCours") : t("donnees.bouton")}
        </Button>
        <p className="text-meta text-muted-foreground">{t("donnees.questions")}</p>
      </form>
    </>
  );
}

const BOUTON_ICONE =
  "inline-flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const CHAMP_LISTE =
  "h-button w-full min-w-0 rounded-field border border-input bg-card px-3 text-item font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

function Erreur({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-small text-destructive">
      {children}
    </p>
  );
}

// Lot P7 · P7-02 · Le clavier du téléphone : une majuscule au début des prénoms et des noms ; pour le courriel ou le
// téléphone, ni majuscule automatique ni correction (iOS mettait une majuscule au courriel), et la touche « suivant ».
// inputMode reste celui du texte : le même champ accepte un courriel ou un numéro.
type Clavier = {
  autoCapitalize?: "words" | "none";
  autoCorrect?: "off";
  spellCheck?: boolean;
  enterKeyHint?: "next";
};
const CLAVIER_NOM: Clavier = { autoCapitalize: "words", enterKeyHint: "next" };
const CLAVIER_CONTACT: Clavier = {
  autoCapitalize: "none",
  autoCorrect: "off",
  spellCheck: false,
  enterKeyHint: "next",
};

function ChampTexte(props: {
  id: string;
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
  erreur?: string;
  aide?: string;
  type?: string;
  autoComplete?: string;
  clavier?: Clavier;
}) {
  const decrit = [
    props.erreur ? `erreur-${props.id}` : null,
    props.aide ? `aide-${props.id}` : null,
  ]
    .filter(Boolean)
    .join(" ");
  // Le prénom et le nom partagent un seul message d'erreur (affiché sous les deux champs)
  const enLigne = props.id === "prenom" || props.id === "nom";
  return (
    <div className={cn("flex flex-col gap-1.5", enLigne && "min-w-0 flex-1")}>
      <label
        htmlFor={props.id}
        className="flex flex-col gap-1.5 text-small font-semibold text-foreground"
      >
        {props.libelle}
        <Input
          id={props.id}
          type={props.type ?? "text"}
          autoComplete={props.autoComplete}
          {...props.clavier}
          value={props.valeur}
          onChange={(e) => props.onChange(e.target.value)}
          aria-invalid={props.erreur !== undefined || undefined}
          aria-describedby={
            enLigne ? (props.erreur ? "erreur-nom" : undefined) : decrit || undefined
          }
        />
      </label>
      {props.aide && (
        <p id={`aide-${props.id}`} className="text-meta text-muted-foreground">
          {props.aide}
        </p>
      )}
      {!enLigne && props.erreur && <Erreur id={`erreur-${props.id}`}>{props.erreur}</Erreur>}
    </div>
  );
}
