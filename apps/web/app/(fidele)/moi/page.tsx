import { Icon } from "@kairo/ui/components/icon";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte } from "../../../lib/fidele";
import { ContenuMoi, ONGLETS, type Onglet } from "./contenu-moi";

// V06-01 · « Moi » (le contenu : contenu-moi.tsx).
// Lot P3 · Les vérifications d'abord (communauté, fiche : 307 inchangé), puis la coque : le titre et l'engrenage, qui ne
// demandent aucune donnée, s'affichent tout de suite ; la carte, les onglets et les préférences arrivent sous <Suspense>.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.moi");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function MoiPage({
  searchParams,
}: {
  searchParams: Promise<{ onglet?: string }>;
}) {
  const demande = (await searchParams).onglet;
  const onglet: Onglet = ONGLETS.includes(demande as Onglet) ? (demande as Onglet) : "parcours";
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person, , t, tn] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
    getTranslations("fidele.moi"),
    getTranslations("fidele.navigation"),
  ]);
  if (person === null) redirect("/connexion");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
      <header className="flex items-center justify-between gap-3 pt-4">
        <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
        {/* L'engrenage (planche « fiche ») : les réglages, dont les notifications (lot 24) */}
        <Link
          prefetch={false}
          href="/moi/reglages"
          aria-label={t("reglages")}
          className="flex size-button shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Icon name="settings" className="size-5.5" />
        </Link>
      </header>
      <Suspense fallback={<SqueletteMoi libelle={tn("chargement")} />}>
        <ContenuMoi community={community} person={person} onglet={onglet} />
      </Suspense>
    </main>
  );
}

// La forme de « Moi » sous le titre : la carte de membre, les onglets, le contenu
function SqueletteMoi({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex flex-col gap-4.5">
      <Squelette className="h-48 rounded-3xl" />
      <Squelette className="h-button rounded-xl" />
      <Squelette className="h-24" />
      <Squelette className="h-40" />
    </ZoneEnChargement>
  );
}
