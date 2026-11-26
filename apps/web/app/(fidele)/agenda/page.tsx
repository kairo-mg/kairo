import { agendaQuerySchema } from "@kairo/core";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte, egliseDuFidele } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { ContenuAgenda } from "./contenu-agenda";

// V06-14 · L'agenda des fidèles (le contenu : contenu-agenda.tsx).
// Lot P3 · Les vérifications d'abord (communauté, fiche, église : 307 et 404 inchangés), puis la coque et son squelette ;
// le module, le fuseau et les programmes arrivent sous <Suspense>. Un redirect() ou un notFound() après la coque
// deviendrait une page 200 (e2e/codes-http.spec.ts).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.agenda");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [brut, t, supabase] = await Promise.all([
    searchParams,
    getTranslations("fidele.navigation"),
    getServerSupabase(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, community.id) : null;
  if (supabase === null || eglise === null) notFound();
  const q = agendaQuerySchema.parse({
    filtre: brut.filtre,
    vue: brut.vue,
    jour: brut.jour,
    mois: brut.mois,
  });
  return (
    // La clé suit l'adresse : changer de filtre ou de jour montre le squelette, puis la nouvelle liste
    <Suspense key={JSON.stringify(q)} fallback={<SqueletteAgenda libelle={t("chargement")} />}>
      <ContenuAgenda supabase={supabase} personId={person.id} eglise={eglise} q={q} />
    </Suspense>
  );
}

// La forme de l'agenda : le titre, la semaine, les filtres, la liste
function SqueletteAgenda({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement
      libelle={libelle}
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar"
    >
      <div className="flex flex-col gap-2 pt-4">
        <Squelette className="h-8 w-36 rounded-chip" />
        <Squelette className="h-4 w-48 rounded-chip" />
      </div>
      <div className="flex gap-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          <Squelette key={i} className="h-16 flex-1 rounded-button" />
        ))}
      </div>
      <div className="flex gap-2">
        <Squelette className="h-10 w-20 rounded-full" />
        <Squelette className="h-10 w-24 rounded-full" />
        <Squelette className="h-10 w-28 rounded-full" />
      </div>
      <Squelette className="h-40" />
      <Squelette className="h-28" />
    </ZoneEnChargement>
  );
}
