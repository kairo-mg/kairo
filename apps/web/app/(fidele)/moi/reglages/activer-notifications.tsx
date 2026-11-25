"use client";

import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState } from "react";
import { enregistrerAppareil, retirerAppareil } from "./actions";

// V06-18 · « Recevoir les notifications sur ce téléphone » : la permission du navigateur, puis l'abonnement Web Push
// (la clé publique VAPID de l'application), enregistré par le serveur. Rien ne se fait sans le geste de la personne.
// Sur iPhone, les notifications ne marchent que dans l'application ajoutée à l'écran d'accueil (iOS 16.4 et plus) : on
// le dit, avec le lien vers le guide (V06-19).
type Etat =
  "verification" | "incompatible" | "installerDabord" | "bloque" | "actif" | "inactif" | "enCours";

function cleEnOctets(cle: string): Uint8Array<ArrayBuffer> {
  const base64 = (cle + "=".repeat((4 - (cle.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const brut = atob(base64);
  const octets = new Uint8Array(new ArrayBuffer(brut.length));
  for (let i = 0; i < brut.length; i += 1) octets[i] = brut.charCodeAt(i);
  return octets;
}

function estIPhone(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function estInstallee(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

async function inscription(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/serwist/sw.js", { scope: "/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

export function ActiverNotifications({ clePublique }: { clePublique: string | null }) {
  const t = useTranslations("fidele.reglages.appareil");
  const [etat, setEtat] = useState<Etat>("verification");
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let annule = false;
    (async () => {
      const prisEnCharge =
        clePublique !== null &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;
      let suivant: Etat;
      if (!prisEnCharge)
        suivant = estIPhone() && !estInstallee() ? "installerDabord" : "incompatible";
      else if (Notification.permission === "denied") suivant = "bloque";
      else {
        const enregistrement = await navigator.serviceWorker.getRegistration("/");
        const abonnement = await enregistrement?.pushManager.getSubscription();
        suivant = abonnement && Notification.permission === "granted" ? "actif" : "inactif";
      }
      if (!annule) setEtat(suivant);
    })().catch(() => {
      if (!annule) setEtat("inactif");
    });
    return () => {
      annule = true;
    };
  }, [clePublique]);

  async function activer() {
    if (clePublique === null) return;
    setErreur(false);
    setEtat("enCours");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setEtat(permission === "denied" ? "bloque" : "inactif");
        return;
      }
      const enregistrement = await inscription();
      const abonnement =
        (await enregistrement.pushManager.getSubscription()) ??
        (await enregistrement.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: cleEnOctets(clePublique),
        }));
      const resultat = await enregistrerAppareil(abonnement.toJSON());
      if (!resultat.ok) throw new Error("refus");
      setEtat("actif");
    } catch {
      setErreur(true);
      setEtat("inactif");
    }
  }

  async function desactiver() {
    setErreur(false);
    setEtat("enCours");
    try {
      const enregistrement = await navigator.serviceWorker.getRegistration("/");
      const abonnement = await enregistrement?.pushManager.getSubscription();
      if (abonnement) {
        await retirerAppareil({ endpoint: abonnement.endpoint });
        await abonnement.unsubscribe();
      }
      setEtat("inactif");
    } catch {
      setErreur(true);
      setEtat("actif");
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      {etat === "verification" && (
        <p className="text-small text-muted-foreground">{t("verification")}</p>
      )}
      {etat === "incompatible" && (
        <p className="text-small text-muted-foreground">{t("incompatible")}</p>
      )}
      {etat === "installerDabord" && (
        <>
          <p className="text-small text-foreground">{t("installerDabord")}</p>
          <Link
            href="/installer"
            className="inline-flex min-h-button items-center font-semibold text-primary hover:underline"
          >
            {t("voirGuide")}
          </Link>
        </>
      )}
      {etat === "bloque" && <p className="text-small text-foreground">{t("bloque")}</p>}
      {etat === "inactif" && (
        <Button type="button" onClick={() => void activer()} className="w-full">
          {t("activer")}
        </Button>
      )}
      {etat === "enCours" && (
        <Button type="button" disabled className="w-full">
          {t("enCours")}
        </Button>
      )}
      {etat === "actif" && (
        <>
          <p className="text-small font-semibold text-foreground">{t("actif")}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void desactiver()}
            className="w-full"
          >
            {t("desactiver")}
          </Button>
        </>
      )}
      <p role="status" className="text-small text-destructive">
        {erreur ? t("erreur") : ""}
      </p>
    </div>
  );
}
