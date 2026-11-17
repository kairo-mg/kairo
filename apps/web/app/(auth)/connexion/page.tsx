import { getPublicStorageUrl } from "@kairo/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getCurrentCommunity } from "../../../lib/community";

// V01-17 · Page de connexion des fidèles, VIDE : aux couleurs de l'église, sans formulaire. La connexion par courriel
// (lien magique ou code) arrive avec V02-07 ; on n'affiche pas de faux formulaire en attendant.
//
// Décision 19 : la page ne montre RIEN de l'église au-delà de son NOM et de son LOGO (ni adresse, ni pasteur, ni
// nombre de membres). Le test de V01-19 le vérifie. La réponse porte déjà X-Robots-Tag: noindex (proxy, V01-09) ;
// la balise robots ci-dessous en est la deuxième barrière.
//
// Mise en page : planche v1.6, écran « inscription », étape « login » (scrInscription) : colonne de 20 px de marge,
// 18 px entre les blocs, logo de 96 px aux coins de 24 px, grand titre de 26 px, texte de 15 px centré.

export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("auth.connexion");
  return {
    title: community ? t("titreOnglet", { eglise: community.name }) : t("titre"),
    robots: { index: false, follow: false },
  };
}

export default async function ConnexionPage() {
  // Le proxy réécrit déjà toute adresse inconnue vers la page neutre : ce cas ne devrait pas arriver
  const community = await getCurrentCommunity();
  if (community === null) notFound();

  const t = await getTranslations("auth.connexion");
  // Règle 9 : l'adresse d'un fichier du stockage se construit par packages/core, jamais à la main
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-safe">
      <div className="flex flex-col gap-4.5 pt-16 pb-8">
        {logo !== null && (
          // Une balise <img> simple, pas next/image : un logo SVG ne doit jamais être servi en ligne dans la page
          // (fiche V01-10). Le fond de la tuile est la couleur principale de l'église, comme dans la planche.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt={t("logo", { eglise: community.name })}
            width={96}
            height={96}
            className="size-24 self-center rounded-3xl bg-brand object-cover"
          />
        )}
        <h1 className="text-center text-display font-extrabold text-foreground">{t("titre")}</h1>
        <p className="text-center text-item leading-normal text-muted-foreground">
          {t("texte", { eglise: community.name })}
        </p>
        <p
          role="status"
          className="rounded-button bg-surface-muted px-3.5 py-3 text-small text-foreground"
        >
          {t("bientot")}
        </p>
      </div>
    </main>
  );
}
