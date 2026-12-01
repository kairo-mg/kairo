import { ZoneEnChargement, Squelette } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import {
  getAdresseAConfirmer,
  getCurrentPerson,
  getSessionUser,
  getVisiteAFaire,
} from "../../lib/auth";
import { getCurrentCommunity } from "../../lib/community";
import { getServerSupabase } from "../../lib/supabase/server";
import { Visite } from "../visite";
import { ContenuAccueil, lireAccueil, type LectureAccueil } from "./contenu-accueil";

// L'accueil de l'espace fidèle (le contenu : contenu-accueil.tsx).
// Lot P3 · « L'écran n'attend jamais » : la page fait TOUTES ses vérifications (communauté, session, fiche, session
// active), puis rend la coque avec un squelette ; le contenu arrive ensuite sous <Suspense>. Le code HTTP part avec le
// premier octet : un redirect() ou un notFound() APRÈS la coque deviendrait une page 200 (le défaut du loading.tsx du
// lot F). Les codes 307 et 404 restent donc vrais (e2e/codes-http.spec.ts).
// fidele_home part EN MÊME TEMPS que les vérifications : pendant que la fiche est lue, l'accueil se calcule déjà.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.accueil");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function HomePage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // La session d'abord : vérifiée sur place (clé publique, sans appel à la base). Un visiteur non connecté va à la
  // connexion sans appeler fidele_home (qui lui serait refusé).
  const [t, supabase, utilisateur] = await Promise.all([
    getTranslations("fidele.navigation"),
    getServerSupabase(),
    getSessionUser(),
  ]);
  if (utilisateur === null) redirect("/connexion");
  // Lancé sans attendre : lireAccueil ne rejette jamais (une erreur devient « erreur », journalisée)
  const lecture: Promise<LectureAccueil> = supabase
    ? lireAccueil(supabase, community.id)
    : Promise.resolve({ etat: "erreur" });
  // En même temps : la fiche (pas de fiche dans cette communauté : à la connexion) et la session active (révoquée ou
  // expirée, V02-16 : à la connexion). Une erreur de cette dernière lecture ne renvoie personne : seul un « non » net.
  const [person, session] = await Promise.all([
    getCurrentPerson(),
    supabase ? supabase.rpc("my_session_is_active") : Promise.resolve({ data: null }),
  ]);
  if (person === null || session.data === false) redirect("/connexion");
  // Lot E2 · Adresse pas encore confirmée (connexion directe après l'inscription) : le bandeau de confirmation.
  // Lu dans le jeton déjà vérifié (getClaims, sans appel à la base).
  // Visite guidée · Encore à montrer à ce compte ? Lu dans le même jeton.
  const [aConfirmer, visite] = await Promise.all([
    getAdresseAConfirmer(),
    getVisiteAFaire("fidele"),
  ]);

  return (
    <>
      <Suspense fallback={<SqueletteAccueil libelle={t("chargement")} />}>
        <ContenuAccueil
          community={community}
          lecture={lecture}
          prenomFiche={person.firstName}
          adresseAConfirmer={aConfirmer}
        />
      </Suspense>
      <Visite espace="fidele" aFaire={visite} />
    </>
  );
}

// La forme de l'accueil (en-tête, verset du jour, prochain programme, annonces), à la même place que le contenu
function SqueletteAccueil({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement
      libelle={libelle}
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar"
    >
      <div className="flex items-center gap-2.5 pt-4">
        <Squelette className="size-11 shrink-0 rounded-xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Squelette className="h-3.5 w-32 rounded-chip" />
          <Squelette className="h-6 w-48 rounded-chip" />
        </div>
        <Squelette className="size-button shrink-0 rounded-full" />
      </div>
      <Squelette className="h-72" />
      <Squelette className="h-44" />
      <Squelette className="h-28" />
    </ZoneEnChargement>
  );
}
