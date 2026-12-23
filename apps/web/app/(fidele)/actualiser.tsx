"use client";

import { TirerPourActualiser } from "@kairo/ui/components/tirer-pour-actualiser";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useEffectEvent, useTransition } from "react";

// Au retour dans l'application après ce délai (téléphone rangé, autre application), l'écran se met à jour tout seul
const RETOUR_APRES_MS = 60_000;
// Informations à jour pour tous les fidèles · Tant que l'écran est visible, l'application demande toutes les
// 20 secondes l'empreinte de ce qu'elle affiche (/api/fidele/version) ; quand elle change, l'écran se met à jour.
export const VERIFIER_TOUTES_LES_MS = 20_000;
// Une échéance plus lointaine que ce plafond est reprogrammée au rendu suivant (setTimeout déborde après 24,8 jours)
const ECHEANCE_MAX_MS = 6 * 60 * 60 * 1000;
// Une marge après l'échéance : le serveur doit voir le programme comme fini quand l'écran lui redemande
const MARGE_ECHEANCE_MS = 2_000;

// La dernière empreinte vue, gardée d'un écran à l'autre : template.tsx remonte ce composant à chaque navigation, et
// un changement survenu entre deux écrans doit quand même être vu
let derniereVersion: string | null = null;
// 404 : le serveur ne sait pas encore donner l'empreinte (migration pas encore passée après un déploiement). On cesse
// de demander jusqu'au prochain chargement complet de l'application ; tirer vers le bas marche toujours.
let versionIndisponible = false;

// Lot F2, revu au lot V1c · Les écrans de l'espace fidèle se mettent à jour SANS ROUE, comme une application native :
// - tirer vers le bas en haut de l'écran (le rebond est celui du téléphone) ;
// - revenir dans l'application après une minute ou plus ;
// - quand l'église publie quelque chose (annonce, direct, programme) pendant que l'écran est ouvert.
// Le serveur renvoie les données de l'écran (router.refresh), sans recharger la page : l'ancien contenu reste affiché
// jusqu'à l'arrivée du nouveau (useTransition), et ce qui est saisi dans un champ reste en place.
// Pourquoi une question toutes les 20 s plutôt que Supabase Realtime : le jeton de session est dans un cookie HttpOnly
// que le navigateur ne peut pas lire, et l'adresse de la base ne se trouve que côté serveur (règle 9).
export function Actualiser({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const actualiser = () => demarrer(() => router.refresh());
  const auRetour = useEffectEvent(actualiser);

  useEffect(() => {
    let cacheLe: number | null = null;
    let annule = false;

    async function verifier() {
      if (versionIndisponible || document.visibilityState !== "visible" || !navigator.onLine)
        return;
      try {
        const reponse = await fetch("/api/fidele/version", { cache: "no-store" });
        if (reponse.status === 404) versionIndisponible = true;
        if (!reponse.ok || annule) return;
        const { version } = (await reponse.json()) as { version?: unknown };
        if (typeof version !== "string") return;
        if (derniereVersion !== null && version !== derniereVersion) auRetour();
        derniereVersion = version;
      } catch {
        // Réseau coupé ou réponse illisible : on réessaiera au prochain tour, sans rien afficher
      }
    }

    function visibilite() {
      if (document.visibilityState === "hidden") {
        cacheLe = Date.now();
      } else if (cacheLe !== null) {
        if (Date.now() - cacheLe >= RETOUR_APRES_MS) auRetour();
        else void verifier();
        cacheLe = null;
      }
    }

    void verifier();
    const minuterie = window.setInterval(() => void verifier(), VERIFIER_TOUTES_LES_MS);
    document.addEventListener("visibilitychange", visibilite);
    return () => {
      annule = true;
      window.clearInterval(minuterie);
      document.removeEventListener("visibilitychange", visibilite);
    };
  }, []);

  return (
    <TirerPourActualiser enCours={enCours} onActualiser={actualiser}>
      {children}
    </TirerPourActualiser>
  );
}

// Le délai avant de remettre l'écran à jour pour une échéance (la fin d'un programme affiché) : null sans échéance ou
// si elle est illisible ; une échéance déjà passée (horloge du téléphone en avance) donne la marge seule.
export function delaiAvantEcheance(instant: string | null, maintenant: number): number | null {
  if (instant === null) return null;
  const echeance = Date.parse(instant);
  if (Number.isNaN(echeance)) return null;
  return Math.min(Math.max(echeance - maintenant, 0) + MARGE_ECHEANCE_MS, ECHEANCE_MAX_MS);
}

// Informations à jour pour tous les fidèles · Remet l'écran à jour à l'heure de fin du programme affiché : un programme
// qui se termine pendant que l'application est ouverte disparaît, comme pour celui qui l'ouvre après. Une seule fois
// par échéance : si le serveur renvoie la même (horloges décalées), rien ne recommence en boucle.
export function ActualiserALEcheance({ instant }: { instant: string | null }) {
  const router = useRouter();
  const aLEcheance = useEffectEvent(() => router.refresh());
  useEffect(() => {
    const delai = delaiAvantEcheance(instant, Date.now());
    if (delai === null) return;
    const minuterie = window.setTimeout(() => aLEcheance(), delai);
    return () => window.clearTimeout(minuterie);
  }, [instant]);
  return null;
}
