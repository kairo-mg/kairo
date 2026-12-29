import { getTranslations } from "next-intl/server";
import Link from "next/link";

// Pages de connexion · Le pied de page légal : Confidentialité, Conditions d'utilisation, et la plateforme qui propulse
// l'église (cahier : marque blanche, Kaïro en retrait). Les liens font 44 px de haut (règle 15) et passent à la ligne
// sur un petit écran (jamais de débordement à 320 px).
export async function PiedLegal({ className }: { className?: string }) {
  const t = await getTranslations("legal.pied");
  const lien =
    "inline-flex min-h-11 items-center px-1 text-meta text-muted-foreground underline underline-offset-4 hover:text-foreground";
  return (
    <footer className={className}>
      <nav
        aria-label={t("navigation")}
        className="flex flex-wrap items-center justify-center gap-x-3"
      >
        <Link prefetch={false} href="/aide" className={lien}>
          {t("aide")}
        </Link>
        <Link prefetch={false} href="/confidentialite" className={lien}>
          {t("confidentialite")}
        </Link>
        <Link prefetch={false} href="/conditions" className={lien}>
          {t("conditions")}
        </Link>
      </nav>
      <p className="text-center text-meta text-muted-foreground">{t("propulse")}</p>
    </footer>
  );
}
