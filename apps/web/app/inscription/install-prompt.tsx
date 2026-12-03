"use client";

import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

type InstallEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Le navigateur décide s'il peut installer. Sans cet événement, une aide explique le raccourci manuel.
// Aucun service worker prématuré : le fonctionnement hors ligne arrive avec V06-17.
const subscribeDisplayMode = (notify: () => void) => {
  const query = window.matchMedia("(display-mode: standalone)");
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
// Safari sur iPhone expose aussi navigator.standalone : les deux mécanismes évitent une proposition inutile.
const standaloneSnapshot = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function InstallPrompt() {
  // Le serveur ignore le mode du navigateur. Le snapshot serveur reste stable, puis React lit le mode réel.
  const standalone = useSyncExternalStore(subscribeDisplayMode, standaloneSnapshot, () => false);
  const t = useTranslations("fidele.install");
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const capture = (event: Event) => {
      // Conserver l'événement permet d'attendre le clic de la personne avant d'ouvrir la proposition native.
      event.preventDefault();
      setOffer(event as InstallEvent);
    };
    const installed = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  if (hidden || standalone) return null;
  return (
    <section
      aria-label={t("title")}
      className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4 print:hidden"
    >
      <h2 className="text-title font-bold text-foreground">{t("title")}</h2>
      <p className="text-small text-muted-foreground">{t("intro")}</p>
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          if (!offer) {
            setHelp(true);
            return;
          }
          try {
            await offer.prompt();
            const choice = await offer.userChoice;
            if (choice.outcome === "accepted") setHidden(true);
          } catch {
            setHelp(true);
          } finally {
            // Un événement d'installation ne se réutilise pas, même si la personne refuse la proposition.
            setOffer(null);
          }
        }}
      >
        {offer ? t("install") : t("how")}
      </Button>
      {help && (
        <div role="status" className="flex flex-col gap-2 text-small text-foreground">
          <p>{t("iphone")}</p>
          <p>{t("android")}</p>
        </div>
      )}
      <Button type="button" variant="ghost" onClick={() => setHidden(true)}>
        {t("later")}
      </Button>
    </section>
  );
}
