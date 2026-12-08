"use client";

import { Icon } from "@kairo/ui/components/icon";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { etapeRetour, filAriane } from "../../../lib/admin/fil-ariane";

// Lot R4 · Où suis-je dans l'administration ? Sur ordinateur et tablette, le fil d'Ariane complet
// (« Tableau de bord › Cultes › Cultes archivés ») ; sur téléphone, où la place manque, une flèche vers l'écran parent
// (« ‹ Cultes »). Rien sur le tableau de bord. Les deux vivent dans la même <nav> : un seul repère pour les lecteurs
// d'écran, et l'élément caché (display: none) n'y est pas lu.
const LIEN =
  "inline-flex min-h-button items-center rounded-field font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function FilAriane() {
  const t = useTranslations("admin");
  const etapes = filAriane(usePathname());
  if (etapes.length === 0) return null;
  const retour = etapeRetour(etapes);
  return (
    <nav aria-label={t("filAriane.libelle")} className="-mt-4 -mb-2 text-small">
      {retour !== null && (
        <Link
          href={retour.href}
          prefetch={false}
          aria-label={t("filAriane.retourVers", { page: t(retour.cle) })}
          className={`${LIEN} gap-1 md:hidden`}
        >
          <Icon name="chevron-left" className="size-4" />
          {t(retour.cle)}
        </Link>
      )}
      <ol className="hidden flex-wrap items-center gap-x-1 md:flex">
        {etapes.map((etape, i) => (
          <li key={etape.href} className="flex items-center gap-1">
            {i > 0 && <Icon name="chevron-right" className="size-4 text-muted-foreground" />}
            {etape.courante ? (
              <span aria-current="page" className="text-muted-foreground">
                {t(etape.cle)}
              </span>
            ) : (
              <Link href={etape.href} prefetch={false} className={LIEN}>
                {t(etape.cle)}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
