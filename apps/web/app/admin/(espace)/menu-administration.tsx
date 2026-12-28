"use client";

import { RailLabel, railIconClass, railItemVariants } from "@kairo/ui/components/admin-shell";
import { Icon, type IconName } from "@kairo/ui/components/icon";
import { cn } from "@kairo/ui/lib/utils";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { isActiveItem } from "../../../lib/admin/menu";

// V02-12 · Les liens du menu, déjà traduits par le layout. Un composant client pour une seule raison : savoir quelle
// page est ouverte (usePathname), y compris après une navigation sans rechargement.
// compteur : une pastille (V07-10, « À faire cette semaine »), lue aussi par les lecteurs d'écran
// Lot P3 (suite) · P3-05 · Préchargement À L'INTENTION : aucun lien n'est préchargé à l'ouverture d'un écran (avant, le
// menu entier l'était : 60 à 65 appels à la base par écran ouvert) ; un lien l'est dès que la souris l'approche, qu'il
// reçoit le focus du clavier ou que le doigt le touche (touchstart arrive 100 à 300 ms avant le clic). Le contenu est
// alors souvent prêt au relâchement, sans rafale.
type Props = {
  items: {
    href: string;
    label: string;
    icon: IconName;
    compteur?: { n: number; libelle: string };
  }[];
};

export function MenuAdministration({ items }: Props) {
  const chemin = usePathname();
  return items.map(({ href, label, icon, compteur }) => {
    const actif = isActiveItem(chemin, href);
    return (
      <LienPrechargeAIntention
        key={href}
        href={href}
        aria-current={actif ? "page" : undefined}
        className={railItemVariants({ active: actif })}
      >
        <IconeLien icon={icon} actif={actif} />
        <RailLabel>{label}</RailLabel>
        {compteur !== undefined && (
          <>
            <span
              aria-hidden="true"
              className="absolute top-0.5 left-4.5 flex min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-meta leading-4 font-bold text-white"
            >
              {compteur.n}
            </span>
            <span className="sr-only">{compteur.libelle}</span>
          </>
        )}
      </LienPrechargeAIntention>
    );
  });
}

// Comme la barre d'onglets de l'espace fidèle (lot F) : dès le clic, pendant que l'écran suivant se prépare, l'icône
// pulse doucement (useLinkStatus ; rien si l'on réduit les animations). Les codes HTTP restent justes : pas de squelette.
function IconeLien({ icon, actif }: { icon: IconName; actif: boolean }) {
  const { pending } = useLinkStatus();
  // v1.7 · Le point d'or sur la rubrique active, collé à son icône : visible menu replié comme déplié (globals.css)
  return (
    <span data-point-or={actif ? "menu" : undefined} className="flex shrink-0">
      <Icon
        name={icon}
        className={cn(railIconClass(actif || pending), pending && "motion-safe:animate-pulse")}
      />
    </span>
  );
}

// Un lien qui passe de « pas de préchargement » à « préchargement complet » au premier signe d'intention (même effet que
// unstable_dynamicOnHover de Next, sans dépendre d'une option instable)
function LienPrechargeAIntention({
  href,
  className,
  children,
  "aria-current": ariaCurrent,
}: {
  href: string;
  className: string;
  children: ReactNode;
  "aria-current": "page" | undefined;
}) {
  const [intention, setIntention] = useState(false);
  const signaler = () => setIntention(true);
  return (
    <Link
      href={href}
      prefetch={intention}
      onPointerEnter={signaler}
      onFocus={signaler}
      onTouchStart={signaler}
      aria-current={ariaCurrent}
      // Visite guidée : chaque lien du menu peut être une étape
      data-visite-lien={href}
      className={className}
    >
      {children}
    </Link>
  );
}
