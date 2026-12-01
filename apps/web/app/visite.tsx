"use client";

import { cleStockageVisite, type EspaceVisite } from "@kairo/core";
import type { Messages } from "@kairo/i18n";
import { VisiteGuidee, type EtapeVisite } from "@kairo/ui/components/visite-guidee";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { terminerVisite } from "./visite-actions";

// Visite guidée des boutons, posée sur l'accueil de chaque espace (fidèle : /, administration : /admin). Les étapes
// visent des attributs data-visite posés sur les boutons ; celles dont le bouton n'est pas là (rôle, module) sont
// sautées. Les textes viennent de fr.json (règle 14).
type Cles = Messages["neutre"]["visite"];
type Etape<E extends EspaceVisite> = { cle: keyof Cles[E]; cible: string | null };
const FIDELE: Etape<"fidele">[] = [
  { cle: "bienvenue", cible: null },
  { cle: "presence", cible: '[data-visite="fidele-presence"]' },
  { cle: "eglise", cible: '[data-visite="fidele-eglise"]' },
  { cle: "agenda", cible: '[data-visite="fidele-agenda"]' },
  { cle: "moi", cible: '[data-visite="fidele-moi"]' },
  { cle: "cloche", cible: '[data-visite="fidele-cloche"]' },
  { cle: "fin", cible: null },
];
const ADMIN: Etape<"admin">[] = [
  { cle: "bienvenue", cible: null },
  { cle: "menu", cible: '[data-visite-lien="/admin"]' },
  { cle: "fideles", cible: '[data-visite-lien="/admin/fideles"]' },
  { cle: "pointage", cible: '[data-visite-lien="/admin/pointage"]' },
  { cle: "suivi", cible: '[data-visite-lien="/admin/suivi"]' },
  { cle: "messages", cible: '[data-visite-lien="/admin/messages"]' },
  { cle: "eglise", cible: '[data-visite="admin-eglise"]' },
  { cle: "cloche", cible: '[data-visite="admin-cloche"]' },
  { cle: "compte", cible: '[data-visite="admin-compte"]' },
  { cle: "fin", cible: null },
];

export function Visite({ espace, aFaire }: { espace: EspaceVisite; aFaire: boolean }) {
  const t = useTranslations("neutre.visite");
  const tf = useTranslations("neutre.visite.fidele");
  const ta = useTranslations("neutre.visite.admin");
  const etapes = useMemo<EtapeVisite[]>(
    () =>
      espace === "fidele"
        ? FIDELE.map(({ cle, cible }) => ({
            cible,
            titre: tf(`${cle}.titre`),
            texte: tf(`${cle}.texte`),
          }))
        : ADMIN.map(({ cle, cible }) => ({
            cible,
            titre: ta(`${cle}.titre`),
            texte: ta(`${cle}.texte`),
          })),
    [espace, tf, ta],
  );
  const libelles = useMemo(
    () => ({
      visite: t("visite"),
      suivant: t("suivant"),
      precedent: t("precedent"),
      passer: t("passer"),
      terminer: t("terminer"),
      progression: (etape: number, total: number) => t("progression", { etape, total }),
    }),
    [t],
  );
  // Le compte s'en souvient (les autres appareils ne la remontreront pas). Un échec n'empêche rien : l'appareil s'en
  // souvient déjà.
  const fin = useCallback(() => {
    void terminerVisite(espace);
  }, [espace]);
  // « Revoir la visite guidée » : ?visite=1 dans l'adresse. La page peut déjà être ouverte (le lien du menu du compte
  // mène à /admin depuis /admin) : on suit donc l'adresse, pas seulement l'ouverture. Chaque demande relance la visite
  // (nouvelle `key`), puis ?visite=1 est retiré de l'adresse (un rechargement ne la rouvre pas).
  const demandee = useSearchParams().get("visite") === "1";
  const [relances, setRelances] = useState(0);
  const [dejaDemandee, setDejaDemandee] = useState(false);
  // Ajustement pendant le rendu (et non dans un effet) : chaque nouvelle demande relance la visite une fois
  if (demandee !== dejaDemandee) {
    setDejaDemandee(demandee);
    if (demandee) setRelances((n) => n + 1);
  }
  useEffect(() => {
    if (!demandee) return;
    const adresse = new URL(window.location.href);
    adresse.searchParams.delete("visite");
    // null, et non window.history.state : avec la marque interne de Next (__NA), le routeur ignorerait ce changement et
    // useSearchParams garderait visite=1 (« Revoir » ne relancerait plus rien)
    window.history.replaceState(null, "", adresse);
  }, [demandee]);
  return (
    <VisiteGuidee
      key={relances}
      forcee={relances > 0}
      etapes={etapes}
      aFaire={aFaire}
      cleStockage={cleStockageVisite(espace)}
      libelles={libelles}
      onFin={fin}
    />
  );
}
