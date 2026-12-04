"use client";

import { lockOfflineCheckin } from "../../../lib/offline/checkin-store";
import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { verrouillerAdministration } from "../connexion/actions";
import { useCallback, useEffect, useRef, useState } from "react";
import { CLE_ACTIVITE, etatInactivite } from "../../../lib/admin/inactivite";

// V02-16 · Déconnexion après inactivité (cahier 6.6) : après 25 minutes sans activité, un avertissement ; après 30, la
// déconnexion (la même route que « Se déconnecter ») et la page de connexion, avec un message.
// L'activité (souris, toucher, clavier, défilement) est partagée entre les onglets par le stockage du navigateur : un
// onglet oublié ne déconnecte pas celui où l'on travaille. Sans stockage (navigation privée), chaque onglet compte seul.
// Pendant l'avertissement, seule « Rester connecté » compte : un geste machinal ne doit pas le faire disparaître.
const VERIFIER_TOUTES_LES_MS = 15_000;
const NOTER_AU_PLUS_TOUTES_LES_MS = 10_000;

function lireActivite(): number {
  try {
    return Number(window.localStorage.getItem(CLE_ACTIVITE)) || 0;
  } catch {
    return 0;
  }
}
function ecrireActivite(instant: number) {
  try {
    window.localStorage.setItem(CLE_ACTIVITE, String(instant));
  } catch {
    // Stockage indisponible : la valeur gardée dans l'onglet suffit
  }
}

export function SurveillanceInactivite() {
  const t = useTranslations("admin.inactivite");
  const [avertir, setAvertir] = useState(false);
  const derniere = useRef(0);
  const bouton = useRef<HTMLButtonElement>(null);
  // L'état courant, lu par l'écouteur sans le réinstaller
  const avertirRef = useRef(avertir);
  useEffect(() => {
    avertirRef.current = avertir;
    if (avertir) {
      // Le QR peut occuper seul le plein écran : en sortir rend l'alerte de
      // sécurité visible, sans prolonger artificiellement la session projetée.
      if (document.fullscreenElement) {
        void document
          .exitFullscreen()
          .catch(() => undefined)
          .finally(() => bouton.current?.focus());
      } else bouton.current?.focus();
    }
  }, [avertir]);

  const noter = useCallback((force = false) => {
    const maintenant = Date.now();
    if (!force && maintenant - derniere.current < NOTER_AU_PLUS_TOUTES_LES_MS) return;
    derniere.current = maintenant;
    ecrireActivite(maintenant);
  }, []);

  useEffect(() => {
    noter(true);
    const surActivite = () => {
      if (!avertirRef.current) noter();
    };
    const evenements = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const e of evenements)
      window.addEventListener(e, surActivite, { passive: true, capture: true });

    const minuterie = window.setInterval(() => {
      const etat = etatInactivite(Math.max(derniere.current, lireActivite()), Date.now());
      if (etat === "deconnecter") {
        window.clearInterval(minuterie);
        // Lot E3 · Verrouiller (et non plus tout déconnecter) : la liste du pointage hors ligne est verrouillée comme
        // avant, l'administration attend le code ; l'espace fidèle reste ouvert
        void lockOfflineCheckin()
          .catch(() => undefined)
          .then(() => verrouillerAdministration())
          .catch(() => undefined)
          .finally(() => window.location.replace("/admin/connexion?raison=verrou"));
      } else {
        setAvertir(etat === "avertir");
      }
    }, VERIFIER_TOUTES_LES_MS);

    return () => {
      for (const e of evenements) window.removeEventListener(e, surActivite, { capture: true });
      window.clearInterval(minuterie);
    };
  }, [noter]);

  if (!avertir) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 px-5">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="inactivite-titre"
        aria-describedby="inactivite-texte"
        className="flex w-full max-w-md flex-col gap-4 rounded-card bg-card p-6 shadow-lg"
      >
        <h2 id="inactivite-titre" className="text-title font-semibold text-foreground">
          {t("titre")}
        </h2>
        <p id="inactivite-texte" className="text-item leading-normal text-muted-foreground">
          {t("texte")}
        </p>
        <Button
          ref={bouton}
          type="button"
          className="self-start"
          onClick={() => {
            noter(true);
            setAvertir(false);
          }}
        >
          {t("rester")}
        </Button>
      </div>
    </div>
  );
}
