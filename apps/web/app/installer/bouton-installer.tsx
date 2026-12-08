"use client";

import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

// V06-19 · Sur Android (et Chrome sur ordinateur), le navigateur propose lui-même l'installation : un bouton l'ouvre en un
// geste. Sur iPhone, Safari n'a pas ce bouton : seul le guide en images (la page) l'explique. Déjà installée : on le dit.
type InvitationInstallation = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Ouverte depuis l'icône de l'écran d'accueil (« standalone ») : l'application est déjà installée. Côté serveur : non.
const AFFICHAGE = "(display-mode: standalone)";
function suivreAffichage(changement: () => void) {
  const requete = window.matchMedia(AFFICHAGE);
  requete.addEventListener("change", changement);
  return () => requete.removeEventListener("change", changement);
}
const ouverteInstallee = () =>
  window.matchMedia(AFFICHAGE).matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function BoutonInstaller() {
  const t = useTranslations("fidele.installer");
  const [invitation, setInvitation] = useState<InvitationInstallation | null>(null);
  const [vientDInstaller, setInstallee] = useState(false);
  const installee =
    useSyncExternalStore(suivreAffichage, ouverteInstallee, () => false) || vientDInstaller;

  useEffect(() => {
    const garder = (evenement: Event) => {
      evenement.preventDefault();
      setInvitation(evenement as InvitationInstallation);
    };
    const fini = () => {
      setInstallee(true);
      setInvitation(null);
    };
    window.addEventListener("beforeinstallprompt", garder);
    window.addEventListener("appinstalled", fini);
    return () => {
      window.removeEventListener("beforeinstallprompt", garder);
      window.removeEventListener("appinstalled", fini);
    };
  }, []);

  if (installee) {
    return (
      <p
        role="status"
        className="rounded-card bg-brand-light p-4 text-item font-semibold text-brand-dark"
      >
        {t("dejaInstallee")}
      </p>
    );
  }
  if (invitation === null) return null;
  return (
    <Button
      type="button"
      className="h-13 w-full"
      onClick={() => {
        void invitation.prompt();
        void invitation.userChoice.then((choix) => {
          if (choix.outcome === "accepted") setInstallee(true);
          setInvitation(null);
        });
      }}
    >
      {t("installerMaintenant")}
    </Button>
  );
}
