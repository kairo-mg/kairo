import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { BoutonToutLu, ContenuNotifications, lireNotifications } from "./contenu-notifications";

// V06-04 · Le centre de notifications (la cloche de l'accueil, planche) : les messages de l'église reçus (V06-05) et,
// pour un responsable, les alertes d'absence de son périmètre (lot 14). Lu ou non lu ; « Tout marquer comme lu ».
// Le texte se construit ici, dans la langue de la personne : la base ne garde que la source de la notification.
// Lot 22 · Un message mène au message complet (V06-09) ; le direct (V06-12) à la page Direct ; le rappel d'anniversaire
// (V06-10, responsables de tribu et de département) dit seulement le nom et le jour, jamais l'âge.
// Lot 24 · Les avis d'accès sensible (décision 21 : accès aux notes ou aux dons, rôle sensible), à la personne concernée
// et au pasteur principal ; ils arrivent aussi sur le téléphone (V06-18) et ne se désactivent pas.
// Lot P3 (suite) · Les vérifications d'abord (communauté, fiche : 404 et 307 vrais), puis le titre et le squelette ; le
// bouton « Tout marquer comme lu » et la liste (contenu-notifications.tsx) arrivent sous <Suspense>. La lecture part EN
// MÊME TEMPS que celle de la fiche.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.notifications");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function NotificationsPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const supabase = await getServerSupabase();
  // La liste n'est pas attendue ici : le contenu l'attend sous <Suspense>
  const lecture = lireNotifications(supabase, community.id);
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person, t, tn] = await Promise.all([
    getCurrentPerson(),
    getTranslations("fidele.notifications"),
    getTranslations("fidele.navigation"),
    appartenanceDuFideleConnecte(community.id),
  ]);
  // Lancée avant la vérification : si la page redirige, personne ne l'attendra ; une panne ne doit pas devenir une
  // erreur « non rattrapée » du serveur (le contenu, lui, la voit et l'affiche vide)
  lecture.catch(() => undefined);
  if (person === null) redirect("/connexion");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-4">
        <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
        <Suspense fallback={null}>
          <BoutonToutLu lecture={lecture} />
        </Suspense>
      </div>
      <Suspense fallback={<SqueletteNotifications libelle={tn("chargement")} />}>
        <ContenuNotifications lecture={lecture} />
      </Suspense>
    </main>
  );
}

// La forme de la liste : quatre cartes
function SqueletteNotifications({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex flex-col gap-2.5">
      {Array.from({ length: 4 }, (_, i) => (
        <Squelette key={i} className="h-28 w-full" />
      ))}
    </ZoneEnChargement>
  );
}
