import { EnTeteEcran } from "../en-tete-ecran";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { ContenuMessages, lireMessages } from "./contenu-messages";

// V06-09 · « Messages et annonces » côté fidèle : les messages de l'église reçus par la personne (jamais ceux d'un
// autre groupe : my_messages ne lit que SA liste de destinataires), du plus récent au plus ancien, nouveaux marqués.
// Lot P3 (suite) · Les vérifications d'abord (communauté, fiche : 404 et 307 vrais), puis le titre et le squelette ; la
// liste (contenu-messages.tsx) arrive sous <Suspense>. Sa lecture part EN MÊME TEMPS que celle de la fiche.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.messages");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function MessagesPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const supabase = await getServerSupabase();
  // La liste n'est pas attendue ici : le contenu l'attend sous <Suspense>
  const lecture = lireMessages(supabase, community.id);
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person, t, tn] = await Promise.all([
    getCurrentPerson(),
    getTranslations("fidele.messages"),
    getTranslations("fidele.navigation"),
    appartenanceDuFideleConnecte(community.id),
  ]);
  // Lancée avant la vérification : si la page redirige, personne ne l'attendra ; une panne ne doit pas devenir une
  // erreur « non rattrapée » du serveur (le contenu, lui, la voit et l'affiche vide)
  lecture.catch(() => undefined);
  if (person === null) redirect("/connexion");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-safe pb-tabbar">
      <EnTeteEcran titre={t("titre")} retour={{ href: "/", libelle: tn("retourAccueil") }} />
      <Suspense fallback={<SqueletteListe libelle={tn("chargement")} />}>
        <ContenuMessages lecture={lecture} />
      </Suspense>
    </main>
  );
}

// La forme de la liste : quatre lignes dans une carte
function SqueletteListe({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex flex-col gap-2">
      {Array.from({ length: 4 }, (_, i) => (
        <Squelette key={i} className="h-24 w-full" />
      ))}
    </ZoneEnChargement>
  );
}
