import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import Link from "next/link";
import { getCurrentPerson } from "../../lib/auth";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@kairo/ui/components/icon";
import { getPublicStorageUrl } from "@kairo/core";
import { Etapes } from "../inscription/etapes";
import { getCurrentCommunity } from "../../lib/community";
import { COOKIE_ENTREE, getQrSecret, lireEntree } from "../../lib/qr";

// V03-01 · Après le scan du QR de l'entrée : bienvenue si le cookie d'entrée (signé, 20 minutes) est valable POUR CETTE
// communauté ; sinon, « scannez le code affiché à l'entrée ».
// V03-02, V03-03 · C'est la première étape de l'inscription (planche « inscription », étape 1) : « Avez-vous déjà un
// compte ? » Non : créer ma fiche (/inscription) ; oui : me connecter. La croix en haut quitte l'inscription.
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
  const entry = await lireEntree(jar.get(COOKIE_ENTREE)?.value, community.id);
  // Un nouveau scan refusé ne doit jamais réutiliser un ancien cookie encore valable.
  const valable =
    entry !== null && raison !== "scan" && raison !== "expire" && raison !== "indisponible";
  // Un fidèle DÉJÀ connecté n'a rien à faire sur l'accueil de l'inscription : avec un culte ouvert, il pointe ; sans culte
  // (code scanné hors d'un culte, code expiré ou refusé), l'écran Présence le lui dit (audit de l'app fidèle, 22 déc.).
  if (raison !== "indisponible" && (await getCurrentPerson()))
    redirect(valable && entry?.service ? "/presence" : "/presence?raison=hors-culte");
  const indisponible = secret === null || raison === "indisponible";
  // Règle 9 : l'adresse d'un fichier du stockage se construit par packages/core
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;

  return (
    // Lot V1b · Comme la planche (scrInscription) : l'écran d'accueil du scan part du haut, sous la zone sûre ; les
    // messages d'erreur restent centrés.
    <main
      className={`mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 py-6 pt-safe pb-safe ${valable ? "justify-start" : "justify-center"}`}
    >
      {valable ? (
        <>
          <div className="mt-6 flex items-center justify-between">
            <Link
              href="/connexion"
              aria-label={t("quitter")}
              className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Icon name="close" className="size-5" />
            </Link>
            <Etapes n={1} libelle={t("etape", { n: 1, total: 4 })} />
            <span className="size-11" />
          </div>
          {logo !== null && (
            // Comme la page de connexion : une balise <img> simple (un logo SVG n'est jamais servi en ligne)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt={community.name}
              width={96}
              height={96}
              className="size-24 self-center rounded-3xl bg-brand object-cover"
            />
          )}
          <h1 className="text-center text-display font-extrabold text-foreground">
            {t("titre", { eglise: community.name })}
          </h1>
          <p className="text-center text-item leading-normal text-muted-foreground">{t("texte")}</p>
          <div className="flex flex-col gap-2.5">
            <p className="text-item font-semibold text-foreground">
              {t("question", { communaute: community.name })}
            </p>
            {/* Lot P7 · P7-01 : les deux seules suites possibles sont préchargées pendant que la personne lit l'écran ;
                le formulaire s'affiche alors au toucher, sans attendre le réseau */}
            <Link
              prefetch
              href="/inscription"
              data-touche="principal"
              className="inline-flex h-button items-center justify-center rounded-button bg-primary px-4 text-copy font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              {t("creer")}
            </Link>
            <Link
              prefetch
              href="/connexion"
              data-touche="contour"
              className="inline-flex h-button items-center justify-center rounded-button border border-border bg-card px-4 text-copy font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t("connexion")}
            </Link>
          </div>
          <p className="text-center text-meta text-muted-foreground">
            {t("unSeulCompte", { communaute: community.name })}
          </p>
        </>
      ) : (
        <>
          <h1 className="text-display font-extrabold text-foreground">
            {indisponible
              ? t("titreIndisponible")
              : raison === "expire"
                ? t("expiredTitle")
                : t("titreScan")}
          </h1>
          <p className="text-item leading-normal text-muted-foreground">
            {indisponible
              ? t("texteIndisponible")
              : raison === "expire"
                ? t("expiredText")
                : t("texteScan")}
          </p>
        </>
      )}
    </main>
  );
}
