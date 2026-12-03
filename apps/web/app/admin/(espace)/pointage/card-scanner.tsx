"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import { cardCheckinSchema } from "@kairo/core";
import { recordCard, type CheckinState } from "./actions";

export function CardScanner({ serviceId }: { serviceId: string }) {
  const t = useTranslations("admin.checkin");
  const video = useRef<HTMLVideoElement>(null);
  const stop = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  const [active, setActive] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState(false);
  const generation = useRef(0);
  // Vrai une fois React chargé : avant, « Activer la caméra » n'aurait aucun effet (vu en e2e sous charge,
  // pointage.spec.ts) ; le bouton reste donc désactivé jusque-là, et ne trompe personne.
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const [scanId, setScanId] = useState(0);
  useEffect(() => {
    const counter = generation;
    mounted.current = true;
    return () => {
      mounted.current = false;
      counter.current++;
      stop.current?.();
    };
  }, []);

  // Lot F2 · L'aperçu est amené à l'écran dès que la caméra s'allume : la personne voit ce qu'elle vise, et Chromium
  // cesse de produire les images d'une vidéo hors de l'écran (aucune carte n'était lue : pointage.spec.ts, CI de #139).
  useEffect(() => {
    if (active) video.current?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  async function start() {
    const current = ++generation.current;
    stop.current?.();
    setScanId(current);
    setError(false);
    setToken("");
    setActive(true);
    try {
      // Chargement local à la demande. Aucune image de la caméra n'est envoyée au serveur.
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (!mounted.current || generation.current !== current || !video.current) return;
      const reader = new BrowserQRCodeReader();
      let found = false;
      const controls = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: "environment" } },
        video.current,
        (result, _error, controls) => {
          if (!result || found || !mounted.current || generation.current !== current) return;
          found = true;
          controls.stop();
          const parsed = cardCheckinSchema.safeParse({ serviceId, token: result.getText() });
          setActive(false);
          if (parsed.success) setToken(parsed.data.token);
          else setError(true);
        },
      );
      if (!mounted.current || generation.current !== current || found) controls.stop();
      else stop.current = () => controls.stop();
    } catch {
      if (mounted.current && generation.current === current) {
        setError(true);
        setActive(false);
      }
    }
  }

  return (
    <details
      className="rounded-card border border-card-line bg-card p-4"
      onToggle={(event) => {
        if (!event.currentTarget.open) {
          generation.current++;
          stop.current?.();
          setActive(false);
        }
      }}
    >
      <summary className="min-h-button cursor-pointer py-3 text-item font-semibold">
        {t("cameraTitle")}
      </summary>
      <div className="flex flex-col gap-3 py-3">
        <p className="text-small text-muted-foreground">{t("cameraHelp")}</p>
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          aria-label={t("cameraPreview")}
          hidden={!active}
          className="aspect-video w-full rounded-card bg-foreground object-cover"
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={start} disabled={!pret || active}>
            {t("startCamera")}
          </Button>
          {active && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                generation.current++;
                stop.current?.();
                setActive(false);
              }}
            >
              {t("stopCamera")}
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-small text-destructive">
            {t("cameraError")}
          </p>
        )}
        {token && (
          <CardConfirmation key={`${scanId}:${token}`} serviceId={serviceId} token={token} />
        )}
      </div>
    </details>
  );
}

// Chaque carte lue possède son état d'envoi : le résultat de la précédente ne bloque pas la suivante.
function CardConfirmation({ serviceId, token }: { serviceId: string; token: string }) {
  const t = useTranslations("admin.checkin");
  const [state, submit, pending] = useActionState(recordCard, { state: "ready" } as CheckinState);
  return (
    <form action={submit} className="flex flex-col gap-3">
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="token" value={token} />
      <p className="text-small">{t("cardRead")}</p>
      <Button type="submit" disabled={pending || state.state === "recorded"}>
        {t(pending ? "saving" : "confirmCard")}
      </Button>
      {state.state !== "ready" && (
        <p role="status" className="text-small">
          {t(state.state)}
        </p>
      )}
    </form>
  );
}

// Aucun abonnement : la valeur ne change qu'une fois, au passage du serveur au navigateur
function sansAbonnement() {
  return () => {};
}
