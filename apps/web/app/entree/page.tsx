import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentCommunity } from "../../lib/community";
import { COOKIE_ENTREE, getQrSecret, lireEntree } from "../../lib/qr";

// V03-01 · Après le scan du QR de l'entrée : bienvenue si le cookie d'entrée (signé, 20 minutes) est valable POUR CETTE
// communauté ; sinon, « scannez le code affiché à l'entrée ». L'inscription en plusieurs étapes (V03-02) partira d'ici ;
// d'ici là, la connexion pour qui a déjà un compte, et l'accueil pour les autres.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.entree");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

type Props = { searchParams: Promise<{ raison?: string | string[] }> };

export default async function EntreePage({ searchParams }: Props) {
  const [community, jar, { raison }] = await Promise.all([
    getCurrentCommunity(),
    cookies(),
    searchParams,
  ]);
  if (community === null) notFound();
  const t = await getTranslations("fidele.entree");
  const secret = getQrSecret();
  const valable = (await lireEntree(jar.get(COOKIE_ENTREE)?.value, community.id)) !== null;
  const indisponible = secret === null || raison === "indisponible";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4.5 px-5 pt-safe pb-safe">
      {valable ? (
        <>
          <h1 className="text-display font-extrabold text-foreground">
            {t("titre", { eglise: community.name })}
          </h1>
          <p className="text-item leading-normal text-muted-foreground">{t("texte")}</p>
          <Link
            href="/connexion"
            className="inline-flex h-button items-center justify-center rounded-button bg-primary px-4 text-small font-medium text-primary-foreground"
          >
            {t("connexion")}
          </Link>
        </>
      ) : (
        <>
          <h1 className="text-display font-extrabold text-foreground">
            {indisponible ? t("titreIndisponible") : t("titreScan")}
          </h1>
          <p className="text-item leading-normal text-muted-foreground">
            {indisponible ? t("texteIndisponible") : t("texteScan")}
          </p>
        </>
      )}
    </main>
  );
}
