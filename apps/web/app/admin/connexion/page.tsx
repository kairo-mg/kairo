import { getPublicStorageUrl } from "@kairo/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getAdminChurchIds } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { FormulaireConnexionAdmin } from "./formulaire-connexion-admin";

// V02-08 · Connexion de l'administration, DISTINCTE de celle des fidèles (cahier 6.6).
// Planche v1.6, écran « login-admin » (authShell) : à gauche une carte (420 px au plus, 28 px de marge intérieure,
// 18 px entre les blocs), à droite le panneau de l'église sur sa couleur foncée. Écarts voulus avec la planche :
//   - pas de verset : un contenu propre à une église, et la page ne montre rien au-delà du nom et du logo (décision 19) ;
//   - pas d'« Étape 1 sur 3 » tant que les étapes 2 (double authentification, V02-10) et 3 (choix de l'église, V02-13)
//     n'existent pas ;
//   - pas de « lien de connexion à la place » : l'administration se connecte par mot de passe (puis code TOTP).
// Une personne déjà connectée avec un rôle d'administration est renvoyée à /admin.

export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.connexion");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function ConnexionAdminPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  if ((await getAdminChurchIds()).length > 0) redirect("/admin");

  const t = await getTranslations("admin.connexion");
  // Règle 9 : l'adresse d'un fichier du stockage se construit par packages/core
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;

  return (
    <main className="flex min-h-dvh flex-col md:flex-row">
      <div className="flex flex-1 items-center justify-center bg-surface-muted/40 px-5 py-10">
        <div className="flex w-full max-w-105 flex-col gap-4.5 rounded-card bg-card p-7 shadow-sm">
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
          <FormulaireConnexionAdmin eglise={community.name} />
          <p className="text-meta text-muted-foreground">{t("pasDeCompte")}</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-center gap-4 bg-brand-dark px-10 py-12 text-white">
        {logo !== null && (
          // Une balise <img> simple : un logo SVG ne doit jamais être servi en ligne dans la page (fiche V01-10)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt={t("logo", { eglise: community.name })}
            width={72}
            height={72}
            className="size-18 rounded-card bg-brand object-cover"
          />
        )}
        <p className="text-display font-extrabold">
          {community.name}
          <br />
          {t("marque")}
        </p>
        <p className="text-small">{t("reserve")}</p>
      </div>
    </main>
  );
}
