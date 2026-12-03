"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import { qrDeLEntree, type QrEntree } from "./actions";

// V03-01 · Le QR de l'entrée, renouvelé à CHAQUE changement de fenêtre de 30 secondes (le serveur dit quand), et non à
// intervalle fixe. Une demande qui échoue masque le code précédent ; on réessaie
// 5 secondes plus tard.
type Props = {
  initial: Extract<QrEntree, { etat: "pret" }>;
  alt: string;
  aide: string;
  serviceId?: string;
  church: string;
  title?: string;
};

export function QrTournant({ initial, alt, aide, serviceId, church, title }: Props) {
  const [qr, setQr] = useState(initial);
  const t = useTranslations("admin.qr");
  const figure = useRef<HTMLElement>(null);
  const [seconds, setSeconds] = useState(Math.ceil(initial.prochainDansMs / 1000));
  const [fullscreen, setFullscreen] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const deadline = Date.now() + qr.prochainDansMs;
    const timer = setInterval(
      () => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
      250,
    );
    return () => clearInterval(timer);
  }, [qr]);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === figure.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (figure.current?.requestFullscreen) await figure.current.requestFullscreen();
      else setUnavailable(true);
    } catch {
      setUnavailable(true);
    }
  }

  useEffect(() => {
    let annule = false;
    let minuterie: ReturnType<typeof setTimeout>;
    const programmer = (dansMs: number) => {
      minuterie = setTimeout(async () => {
        const suivant = await qrDeLEntree(serviceId).catch(() => null);
        if (annule) return;
        if (suivant?.etat === "pret") {
          setStale(false);
          setQr(suivant);
          programmer(suivant.prochainDansMs + 250);
        } else {
          setStale(true);
          programmer(5_000);
        }
      }, dansMs);
    };
    programmer(initial.prochainDansMs + 250);
    return () => {
      annule = true;
      clearTimeout(minuterie);
    };
  }, [initial, serviceId]);

  return (
    <figure
      ref={figure}
      className="flex w-full flex-col items-center justify-center gap-3 bg-card p-4"
    >
      <h2 className="text-center text-title font-semibold text-foreground">{church}</h2>
      {title && <p className="text-center text-item text-foreground">{title}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element -- une image SVG dessinée par le serveur (adresse data:) */}
      <img
        hidden={stale}
        src={qr.image}
        alt={alt}
        width={360}
        height={360}
        className="aspect-square w-full max-w-96 rounded-card bg-white p-2"
      />
      <figcaption className="text-small text-muted-foreground">{aide}</figcaption>
      {stale && (
        <p role="status" className="text-item text-muted-foreground">
          {t("refreshUnavailable")}
        </p>
      )}
      <p className="text-meta text-muted-foreground">{t("countdown", { seconds })}</p>
      <Button type="button" variant="outline" onClick={toggleFullscreen}>
        {t(fullscreen ? "exitFullscreen" : "fullscreen")}
      </Button>
      {unavailable && (
        <p role="status" className="text-small text-muted-foreground">
          {t("fullscreenUnavailable")}
        </p>
      )}
    </figure>
  );
}
