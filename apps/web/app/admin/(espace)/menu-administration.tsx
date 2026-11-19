"use client";

import { RailLabel, railIconClass, railItemVariants } from "@kairo/ui/components/admin-shell";
import { Icon, type IconName } from "@kairo/ui/components/icon";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActiveItem } from "../../../lib/admin/menu";

// V02-12 · Les liens du menu, déjà traduits par le layout. Un composant client pour une seule raison : savoir quelle
// page est ouverte (usePathname), y compris après une navigation sans rechargement.
type Props = { items: { href: string; label: string; icon: IconName }[] };

export function MenuAdministration({ items }: Props) {
  const chemin = usePathname();
  return items.map(({ href, label, icon }) => {
    const actif = isActiveItem(chemin, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={actif ? "page" : undefined}
        className={railItemVariants({ active: actif })}
      >
        <Icon name={icon} className={railIconClass(actif)} />
        <RailLabel>{label}</RailLabel>
      </Link>
    );
  });
}
