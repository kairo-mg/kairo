"use client";

import { cleStockageVisite, type EspaceVisite } from "@kairo/core";
import type { Messages } from "@kairo/i18n";
import { VisiteGuidee, type EtapeVisite } from "@kairo/ui/components/visite-guidee";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { terminerVisite } from "./visite-actions";

// Visite guidée des boutons, montrée sur l'accueil de chaque espace (fidèle : /, administration : /admin). Elle est
// posée dans la MISE EN PAGE de l'espace, qui reste montée d'un écran à l'autre : changer ?visite=1 remonte la page
// entière (Next), pas la mise en page, donc la visite ouverte n'est pas perdue. Les étapes
// visent des attributs data-visite posés sur les boutons ; celles dont le bouton n'est pas là (rôle, module) sont
// sautées. Les textes viennent de fr.json (règle 14).
type Cles = Messages["neutre"]["visite"];
type Etape<E extends EspaceVisite> = { cle: keyof Cles[E]; cible: string | null };
const ACCUEIL: Record<EspaceVisite, string> = { fidele: "/", admin: "/admin" };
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
  // « Revoir la visite guidée » : ?visite=1 dans l'adresse de l'accueil. On suit l'adresse (et non la seule ouverture
  // de l'écran) : le lien du menu du compte mène à /admin depuis /admin. Chaque demande relance la visite (nouvelle
  // `key`), puis le routeur retire ?visite=1 (un rechargement ne la rouvre pas) ; seule la page est remontée.
  const chemin = usePathname();
  const routeur = useRouter();
  const surAccueil = chemin === ACCUEIL[espace];
  const parametres = useSearchParams();
  const demandee = surAccueil && parametres.get("visite") === "1";
  const [relances, setRelances] = useState(0);
  const [dejaDemandee, setDejaDemandee] = useState(false);
  // Ajustement pendant le rendu (et non dans un effet) : chaque nouvelle demande relance la visite une fois
  if (demandee !== dejaDemandee) {
    setDejaDemandee(demandee);
    if (demandee) setRelances((n) => n + 1);
  }
  useEffect(() => {
    if (demandee) routeur.replace(ACCUEIL[espace], { scroll: false });
  }, [demandee, routeur, espace]);
  if (!surAccueil) return null;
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
