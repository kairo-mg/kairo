"use client";

import { Icon } from "@kairo/ui/components/icon";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { verrouillerAdministration } from "../connexion/actions";

// Lot G2 · Le rond aux initiales ouvre le menu du compte (comme les grandes applications) : qui je suis, Mon compte,
// mes appareils, mon espace fidèle, verrouiller l'administration (le verrou d'E3, à la demande), se déconnecter.
// Échap ou un clic ailleurs le ferme ; le focus revient au rond. Les rôles affichés viennent du contexte déjà lu.
export function MenuCompte({
  initiales,
  nom,
  courriel,
  roles,
}: {
  initiales: string;
  nom: string;
  courriel: string;
  roles: string;
}) {
  const t = useTranslations("admin.compte.menu");
  const tv = useTranslations("neutre.visite");
  const menuId = useId();
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  // Vrai une fois React chargé : avant, un appui sur le rond n'ouvrait rien (vu en e2e juste après la connexion,
  // compte.spec.ts) ; le bouton reste donc désactivé jusque-là, comme « Activer la caméra » du pointage.
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!ouvert) return;
    const clavier = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOuvert(false);
        bouton.current?.focus();
      }
    };
    const clic = (event: MouseEvent) => {
      if (racine.current && !racine.current.contains(event.target as Node)) setOuvert(false);
    };
    document.addEventListener("keydown", clavier);
    document.addEventListener("mousedown", clic);
    return () => {
      document.removeEventListener("keydown", clavier);
      document.removeEventListener("mousedown", clic);
    };
  }, [ouvert]);

  const LIEN =
    "flex min-h-button items-center gap-3 px-4 text-small text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

  return (
    <div ref={racine} className="relative">
      <button
        ref={bouton}
        type="button"
        aria-expanded={ouvert}
        aria-controls={menuId}
        aria-label={t("ouvrir", { nom })}
        data-visite="admin-compte"
        disabled={!pret}
        onClick={() => setOuvert((v) => !v)}
        className="flex size-button items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-brand/10 text-meta font-bold text-brand-dark"
        >
          {initiales}
        </span>
      </button>
      {ouvert && (
        <div
          id={menuId}
          role="region"
          aria-label={t("compte")}
          className="absolute right-0 z-40 mt-2 flex w-72 max-w-screen flex-col overflow-hidden rounded-card border border-card-line bg-card text-foreground shadow-lg"
        >
          <div className="flex flex-col gap-0.5 border-b border-border px-4 py-3">
            <span className="text-item font-bold">{nom}</span>
            <span className="text-small break-all text-muted-foreground">{courriel}</span>
            <span className="text-meta text-muted-foreground">{roles}</span>
          </div>
          <nav aria-label={t("compte")} className="flex flex-col py-1">
            <Link
              prefetch={false}
              href="/admin/compte"
              onClick={() => setOuvert(false)}
              className={LIEN}
            >
              <Icon name="user" className="size-4" />
              {t("compte")}
            </Link>
            <Link
              prefetch={false}
              href="/admin/appareils"
              onClick={() => setOuvert(false)}
              className={LIEN}
            >
              <Icon name="device" className="size-4" />
              {t("appareils")}
            </Link>
            <Link prefetch={false} href="/" className={LIEN}>
              <Icon name="home" className="size-4" />
              {t("espaceFidele")}
            </Link>
            {/* Visite guidée · La revoir quand on veut (le tableau de bord la rouvre avec ?visite=1) */}
            <Link
              prefetch={false}
              href="/admin?visite=1"
              onClick={() => setOuvert(false)}
              className={LIEN}
            >
              <Icon name="eye" className="size-4" />
              {tv("revoir")}
            </Link>
          </nav>
          <div className="flex flex-col border-t border-border py-1">
            <button
              type="button"
              onClick={() => {
                void verrouillerAdministration().then(() =>
                  window.location.replace("/admin/connexion?raison=verrou"),
                );
              }}
              className={LIEN}
            >
              <Icon name="lock" className="size-4" />
              {t("verrouiller")}
            </button>
            <form action="/auth/deconnexion" method="post">
              <input type="hidden" name="espace" value="admin" />
              <button type="submit" className={`${LIEN} w-full text-destructive`}>
                <Icon name="sign-out" className="size-4" />
                {t("deconnexion")}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Aucun abonnement : la valeur ne change qu'une fois, au passage du serveur au navigateur
function sansAbonnement() {
  return () => {};
}
