"use client";

import { cleStockageVisite, type EspaceVisite } from "@kairo/core";
import type { Messages } from "@kairo/i18n";
import { VisiteGuidee, type EtapeVisite } from "@kairo/ui/components/visite-guidee";
import { useTranslations } from "next-intl";
import { useCallback, useMemo } from "react";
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
  return (
    <VisiteGuidee
      etapes={etapes}
      aFaire={aFaire}
      cleStockage={cleStockageVisite(espace)}
      libelles={libelles}
      onFin={fin}
    />
  );
}
