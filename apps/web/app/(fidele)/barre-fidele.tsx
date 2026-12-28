"use client";

import { Icon, type IconName } from "@kairo/ui/components/icon";
import { cn } from "@kairo/ui/lib/utils";
import { useTranslations } from "next-intl";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

// V06-01 · La barre d'onglets de l'espace fidèle (planche, « tabbar ») : en bas de l'écran, au-dessus de la zone sûre,
// avec le bouton rond « Pointer ma présence » au centre. Seuls les écrans qui EXISTENT ont un onglet : « Agenda »
// (V06-14) entre la présence et « Moi », comme dans la planche.
type Onglet = { href: string; cle: "accueil" | "eglise" | "agenda" | "moi"; icone: IconName };
const AVANT: Onglet[] = [
  { href: "/", cle: "accueil", icone: "home" },
  { href: "/eglise", cle: "eglise", icone: "users" },
];
const APRES: Onglet[] = [
  { href: "/agenda", cle: "agenda", icone: "calendar" },
  { href: "/moi", cle: "moi", icone: "user" },
];

// Lot F · Le contenu d'un onglet : dès le toucher, pendant que la page suivante se prépare, l'onglet prend la couleur
// active et son icône pulse doucement (useLinkStatus ; arrêté si l'on réduit les animations). Les codes HTTP des pages
// restent justes (404, redirections) : pas de squelette envoyé avant la page.
function ContenuOnglet({
  icone,
  libelle,
  actif,
}: {
  icone: IconName;
  libelle: string;
  actif: boolean;
}) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={cn(
        "flex flex-col items-center gap-0.5",
        actif || pending ? "text-brand-dark" : "text-muted-foreground",
      )}
    >
      {/* v1.7 · L'onglet actif : une pastille claire derrière l'icône et le point d'or (globals.css, data-point-or) */}
      <span
        data-point-or={actif ? "onglet" : undefined}
        className={cn(
          "flex h-7 w-14 items-center justify-center rounded-full transition-colors motion-reduce:transition-none",
          (actif || pending) && "bg-primary/10",
        )}
      >
        <Icon name={icone} className={cn("size-6", pending && "motion-safe:animate-pulse")} />
      </span>
      {libelle}
    </span>
  );
}

function PastillePresence() {
  const { pending } = useLinkStatus();
  return (
    <span
      className={cn(
        "-mt-5 flex size-14 items-center justify-center rounded-full border-4 border-background bg-primary text-primary-foreground transition-transform active:scale-95 motion-reduce:transition-none",
        pending && "motion-safe:animate-pulse",
      )}
    >
      <Icon name="qr" className="size-6" />
    </span>
  );
}

export function BarreFidele() {
  const t = useTranslations("fidele.navigation");
  const chemin = usePathname();
  const onglet = ({ href, cle, icone }: Onglet) => {
    const actif = href === "/" ? chemin === "/" : chemin.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        // Lot P3 · Les quatre onglets sont préchargés en entier (données comprises) : le toucher est immédiat. Gardés
        // 30 s au plus (staleTimes.static, next.config.ts) ; partout ailleurs, prefetch={false}.
        prefetch={true}
        aria-current={actif ? "page" : undefined}
        data-visite={`fidele-${cle}`}
        className={cn(
          "flex min-h-button min-w-16 flex-col items-center rounded-button pt-1 text-meta font-semibold transition-transform focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-95 motion-reduce:transition-none",
        )}
      >
        <ContenuOnglet icone={icone} libelle={t(cle)} actif={actif} />
      </Link>
    );
  };
  const presence = chemin.startsWith("/presence");
  return (
    <nav
      aria-label={t("libelle")}
      data-barre-fidele=""
      className="fixed inset-x-0 bottom-0 z-20 h-tabbar border-t border-border bg-card pb-safe"
    >
      <div className="mx-auto flex w-full max-w-md items-start justify-around px-2 pt-1.5">
        {AVANT.map(onglet)}
        <Link
          href="/presence"
          // La présence ouvre la caméra : rien à préparer d'avance
          prefetch={false}
          aria-label={t("presence")}
          data-visite="fidele-presence"
          aria-current={presence ? "page" : undefined}
          className="flex h-13 w-16 items-start justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <PastillePresence />
        </Link>
        {APRES.map(onglet)}
      </div>
    </nav>
  );
}
