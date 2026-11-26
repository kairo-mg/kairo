import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { egliseDuFideleEcran } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { ContenuEglise } from "./contenu-eglise";

// V06-01 · « Mon église » (onglet de la barre du bas). Pour l'instant : les départements de son église, pour demander à
// en rejoindre un ou le quitter (V03-11, déplacés de l'accueil). La base applique la politique d'adhésion de l'église ;
// les demandes sont décidées par le responsable du département. La tribu, le direct et les programmes s'ajoutent avec
// leurs tâches de la 0.6.0.
// Lot P3 (suite) · Les vérifications d'abord (communauté, fiche : 404 et 307 vrais), puis le titre et le squelette ; les
// départements (contenu-eglise.tsx) arrivent sous <Suspense>. Leur lecture part EN MÊME TEMPS que celle de la fiche.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.eglise");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function EglisePage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 (suite) · La fiche et l'écran EN MÊME TEMPS : fidele_eglise rend, en UN appel, les départements de SON église
  // et le statut de SES adhésions. La règle du lot M est dans la fonction SQL : un pasteur ou un super admin lit les
  // départements de toutes ses églises et TOUTES les adhésions de l'église ; filtrés sur SON église et SA fiche, il ne
  // voit pas « Membre » partout. La promesse n'est pas attendue ici : le contenu l'attend sous <Suspense>.
  const supabase = await getServerSupabase();
  const ecranPromis = supabase
    ? egliseDuFideleEcran(supabase, community.id)
    : Promise.resolve(null);
  const [person, t, tn] = await Promise.all([
    getCurrentPerson(),
    getTranslations("fidele.eglise"),
    getTranslations("fidele.navigation"),
  ]);
  // Lancée avant la vérification : si la page redirige, personne ne l'attendra ; une panne ne doit pas devenir une
  // erreur « non rattrapée » du serveur (le contenu, lui, la voit et l'affiche vide)
  ecranPromis.catch(() => undefined);
  if (person === null) redirect("/connexion");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
      <h1 className="pt-4 text-display font-extrabold text-foreground">{t("titre")}</h1>
      <Suspense fallback={<SqueletteEglise libelle={tn("chargement")} />}>
        <ContenuEglise ecranPromis={ecranPromis} />
      </Suspense>
    </main>
  );
}

// La forme de la liste des départements : le titre, le texte, trois cartes
function SqueletteEglise({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex flex-col gap-3">
      <Squelette className="h-6 w-40 rounded-chip" />
      <Squelette className="h-10 w-full rounded-chip" />
      {Array.from({ length: 3 }, (_, i) => (
        <Squelette key={i} className="h-28 w-full" />
      ))}
    </ZoneEnChargement>
  );
}
