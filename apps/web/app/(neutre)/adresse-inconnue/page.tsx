import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

// Page neutre : on ne sait pas de quelle église il s'agit, donc elle n'affiche AUCUNE information sur une
// église, ni son nom, ni son logo, ni ses couleurs (décision 19). Le texte vient de fr.json, par next-intl (règle 14).
// Le proxy y réécrit toute requête dont l'adresse n'est celle d'aucune communauté.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("neutre.adresseInconnue");
  return { title: t("titre"), robots: { index: false, follow: false } };
}

export default async function AdresseInconnuePage() {
  const t = await getTranslations("neutre.adresseInconnue");
  return (
    <>
      <title>{t("titre")}</title>
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-md space-y-3">
          <h1 className="text-2xl font-semibold text-neutral-900">{t("titre")}</h1>
          <p className="text-base text-neutral-700">{t("texte")}</p>
        </div>
      </main>
    </>
  );
}
