"use client";

import { adresseEntreeScannee } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { obtenirMaCarte, type EtatCarte } from "./carte-actions";

// Lot E1 · L'écran « Présence » de la planche : deux onglets, « Scanner le code » (la caméra DANS l'application) et
// « Ma carte » (son QR personnel, à montrer à l'accueil). Le code lu n'est suivi que s'il mène à l'entrée d'une église
// de CETTE application (adresseEntreeScannee, packages/core) ; l'entrée vérifie ensuite le jeton et ramène ici, sur la
// confirmation. Aucune image de la caméra ne quitte le téléphone.
const sansAbonnement = () => () => {};

export function OngletsPresence() {
  const t = useTranslations("fidele.presence");
  const [onglet, setOnglet] = useState<"scanner" | "carte">("scanner");
  const onglets = ["scanner", "carte"] as const;
  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label={t("modes")}
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
      >
        {onglets.map((o) => (
          <button
            key={o}
            type="button"
            role="tab"
            id={`onglet-${o}`}
            aria-selected={onglet === o}
            aria-controls={`panneau-${o}`}
            onClick={() => setOnglet(o)}
            className={`flex min-h-button items-center justify-center rounded-lg text-small font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
              onglet === o ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
            }`}
          >
            {t(o)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panneau-${onglet}`} aria-labelledby={`onglet-${onglet}`}>
        {onglet === "scanner" ? <ScannerPresence /> : <MaCarte />}
      </div>
    </div>
  );
}

function ScannerPresence() {
  const t = useTranslations("fidele.presence");
  const video = useRef<HTMLVideoElement>(null);
  const arreter = useRef<(() => void) | null>(null);
  const generation = useRef(0);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState<"cameraRefusee" | "codeEtranger" | "ouverture" | null>(
    null,
  );
  // Vrai une fois React chargé : avant, le bouton n'aurait aucun effet
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

  useEffect(() => {
    const compteur = generation;
    return () => {
      compteur.current++;
      arreter.current?.();
    };
  }, []);

  async function demarrer() {
    const courante = ++generation.current;
    arreter.current?.();
    setMessage(null);
    setActive(true);
    try {
      // Chargement local à la demande, la même bibliothèque que le pointage de l'accueil
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (generation.current !== courante || !video.current) return;
      const lecteur = new BrowserQRCodeReader();
      let trouve = false;
      const controles = await lecteur.decodeFromConstraints(
        { audio: false, video: { facingMode: "environment" } },
        video.current,
        (resultat, _erreur, controles) => {
          if (!resultat || trouve || generation.current !== courante) return;
          const chemin = adresseEntreeScannee(resultat.getText(), window.location.origin);
          if (chemin === null) {
            // Un autre code (affiche, produit…) : on le dit, et la caméra continue de chercher
            setMessage("codeEtranger");
            return;
          }
          trouve = true;
          controles.stop();
          setMessage("ouverture");
          window.location.assign(chemin);
        },
      );
      if (generation.current !== courante || trouve) controles.stop();
      else arreter.current = () => controles.stop();
    } catch {
      if (generation.current === courante) {
        setMessage("cameraRefusee");
        setActive(false);
      }
    }
  }

  function couper() {
    generation.current++;
    arreter.current?.();
    setActive(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Lot V1 · Coins de visée en doré sur le vert foncé (planche ; charte : le doré va avec le vert) */}
      <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-3xl bg-brand-dark text-brand-foreground">
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          aria-label={t("apercu")}
          hidden={!active}
          className="absolute inset-0 size-full object-cover"
        />
        {/* Le viseur de la planche : quatre coins, et la consigne */}
        <span
          aria-hidden="true"
          className="absolute top-10 left-10 size-12 rounded-tl-xl border-t-4 border-l-4 border-brand-secondary"
        />
        <span
          aria-hidden="true"
          className="absolute top-10 right-10 size-12 rounded-tr-xl border-t-4 border-r-4 border-brand-secondary"
        />
        <span
          aria-hidden="true"
          className="absolute bottom-24 left-10 size-12 rounded-bl-xl border-b-4 border-l-4 border-brand-secondary"
        />
        <span
          aria-hidden="true"
          className="absolute right-10 bottom-24 size-12 rounded-br-xl border-r-4 border-b-4 border-brand-secondary"
        />
        <p className="relative px-6 text-center text-small font-semibold">{t("viser")}</p>
        <div className="absolute inset-x-0 bottom-5 flex justify-center">
          {active ? (
            <Button type="button" variant="outline" onClick={couper} className="bg-card">
              {t("fermerCamera")}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => void demarrer()}
              disabled={!pret}
              className="bg-brand-foreground text-brand-dark hover:bg-brand-foreground/90"
            >
              {t("ouvrirCamera")}
            </Button>
          )}
        </div>
      </div>
      <p className="text-center text-small text-muted-foreground">{t("aideScanner")}</p>
      {message !== null && (
        <p
          role={message === "ouverture" ? "status" : "alert"}
          className={
            message === "ouverture"
              ? "text-small text-muted-foreground"
              : "text-small text-destructive"
          }
        >
          {t(message)}
        </p>
      )}
    </div>
  );
}

function MaCarte() {
  const t = useTranslations("fidele.presence");
  const [carte, setCarte] = useState<EtatCarte | null>(null);
  const [enCours, demarrer] = useTransition();
  function afficher() {
    demarrer(async () => {
      setCarte(await obtenirMaCarte());
    });
  }
  return (
    <section
      aria-labelledby="ma-carte"
      className="flex flex-col items-center gap-4 rounded-card border border-card-line bg-card p-6 text-center"
    >
      <h2 id="ma-carte" className="text-title font-bold text-foreground">
        {t("carteTitre")}
      </h2>
      {carte?.etat === "ok" ? (
        // Le QR vient du serveur (qrcode), en image : aucune donnée saisie n'est interprétée comme du HTML
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={carte.image}
          alt={t("carteImage")}
          width={240}
          height={240}
          className="size-60 rounded-xl bg-background"
        />
      ) : (
        <Button type="button" onClick={afficher} disabled={enCours}>
          {enCours ? t("carteChargement") : t("carteAfficher")}
        </Button>
      )}
      {carte?.etat === "erreur" && !enCours && (
        <p role="alert" className="text-small text-destructive">
          {t("carteErreur")}
        </p>
      )}
      <p className="max-w-xs text-small text-muted-foreground">{t("carteAide")}</p>
      <p className="max-w-xs text-meta text-muted-foreground">{t("carteSecurite")}</p>
    </section>
  );
}
