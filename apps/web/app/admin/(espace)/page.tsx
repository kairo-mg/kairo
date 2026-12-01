import { hasModule, lireFiltresTableau } from "@kairo/core";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { verifierAccesAdmin } from "../../../lib/admin/acces";
import { getAdminContext, getVisiteAFaire } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { Visite } from "../../visite";
import { ContenuTableau } from "./contenu-tableau";

// V02-08, V02-12 · Le tableau de bord de l'administration (planche « tableau »).
// Lot 30 · Pour le pasteur et le super admin, module Présences actif (la base le revérifie : admin_dashboard) :
//  - V07-05 · les indicateurs clés : présents au dernier culte (visiteurs, enfants, écart avec la moyenne des 4
//    derniers), moyenne de la période et de la précédente, nouveaux venus, dons de la période (s'ils peuvent lire les
//    totaux), fidèles à suivre (module Suivi pastoral) ; la présence par tribu au dernier culte ; les dons par catégorie ;
//  - V07-07 · les filtres dans l'adresse : période (mois, trimestre, année), tribu, type de culte ;
//  - V07-08 · tout vient des agrégats de la base : des nombres, jamais un nom de personne.
// Lot 31 · V07-10 « À faire cette semaine » en tête, puis les indicateurs ; V07-06 les graphiques. Les autres rôles
//   gardent l'accueil.
// Lot P6 · Les vérifications d'abord (accès, rôles, module : le même appel admin_context que le gabarit), puis le
//   squelette ; le contenu (contenu-tableau.tsx, un seul appel admin_dashboard) arrive sous <Suspense>. Un redirect()
//   après le squelette deviendrait une page 200 (e2e/admin/codes-http.spec.ts).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.accueil");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [acces, contexte, t, tf, parametres, visite] = await Promise.all([
    verifierAccesAdmin(),
    getAdminContext(),
    getTranslations("admin.accueil"),
    getTranslations("admin.formation"),
    searchParams,
    // Visite guidée · Encore à montrer à ce compte ? Lu dans le jeton déjà vérifié.
    getVisiteAFaire("admin"),
  ]);
  if (!acces.ok || contexte === null) redirect("/admin/connexion");
  const { eglise, personne } = acces;
  // V07-12 · Après un changement d'espace (sélecteur, « Ouvrir » ou « Quitter le mode formation ») : l'annonce de la
  // planche, selon l'église active RÉELLE (jamais selon l'adresse seule)
  const annonce =
    parametres.espace === "formation" && eglise.isTraining ? (
      <p role="status" className="text-small font-semibold text-foreground">
        {tf("annonceFormation")}
      </p>
    ) : parametres.espace === "reelle" && !eglise.isTraining ? (
      <p role="status" className="text-small font-semibold text-foreground">
        {tf("annonceReelle", { eglise: eglise.name })}
      </p>
    ) : null;
  const pasteurOuAdmin = eglise.isSuperAdmin || contexte.roles.includes("pastor");
  if (!pasteurOuAdmin || !hasModule(contexte.modules, "presences")) {
    return (
      <>
        {annonce}
        <h1 className="text-display font-semibold text-foreground">{t("titre")}</h1>
        <section className="rounded-card border border-border bg-card p-6">
          <p className="text-item leading-normal text-muted-foreground">
            {t("texte", { prenom: personne.firstName })}
          </p>
        </section>
        <Visite espace="admin" aFaire={visite} />
      </>
    );
  }

  const [filtres, tg] = await Promise.all([
    Promise.resolve(lireFiltresTableau(parametres)),
    getTranslations("admin.gabarit"),
  ]);
  return (
    <>
      {annonce}
      {/* La clé suit les filtres : changer de période ou de tribu montre le squelette, puis les nouveaux chiffres */}
      <Suspense
        key={JSON.stringify(filtres)}
        fallback={<SqueletteTableau libelle={tg("chargement")} />}
      >
        <ContenuTableau eglise={eglise} filtres={filtres} />
      </Suspense>
      <Visite espace="admin" aFaire={visite} />
    </>
  );
}

// La forme du tableau : le titre et les filtres, « À faire », cinq indicateurs, deux graphiques
function SqueletteTableau({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Squelette className="h-8 w-56 rounded-chip" />
          <Squelette className="h-4 w-72 rounded-chip" />
        </div>
        <Squelette className="h-11 w-64 rounded-xl" />
      </div>
      <div className="flex flex-wrap gap-3">
        <Squelette className="h-11 w-48 rounded-lg" />
        <Squelette className="h-11 w-48 rounded-lg" />
      </div>
      <Squelette className="h-36 w-full" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Squelette key={i} className="h-32" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Squelette className="h-72" />
        <Squelette className="h-72" />
      </div>
    </ZoneEnChargement>
  );
}
