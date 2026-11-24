import { Button } from "@kairo/ui/components/button";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../lib/auth";
import { getCurrentCommunity } from "../../lib/community";
import { getServerSupabase } from "../../lib/supabase/server";
import { BarreFidele } from "../barre-fidele";

// V06-01 · « Moi » (onglet de la barre du bas). Pour l'instant : signaler une absence (V05-15, déplacé de l'accueil) et
// se déconnecter. La carte de membre, la série, le parcours, la fiche modifiable et les réglages s'ajoutent avec leurs
// tâches de la 0.6.0 (lots 25 et 26).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.moi");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function MoiPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");
  const [t, supabase] = await Promise.all([getTranslations("fidele.moi"), getServerSupabase()]);
  // Le lien n'apparaît que si la personne peut signaler une absence (module Suivi pastoral actif dans son église)
  const { data: absenceChurches } = supabase
    ? await supabase.rpc("my_absence_churches", { p_community: community.id })
    : { data: [] };

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <h1 className="pt-4 text-display font-extrabold text-foreground">{t("titre")}</h1>
        <p className="text-item font-semibold text-foreground">
          {person.firstName} {person.lastName}
        </p>
        {!!absenceChurches?.length && (
          <Link
            href="/absences"
            className="flex min-h-button items-center rounded-card border border-border bg-card p-4 font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("absences")}
          </Link>
        )}
        <form action="/auth/deconnexion" method="post">
          <Button type="submit" variant="outline" className="w-full">
            {t("deconnexion")}
          </Button>
        </form>
      </main>
      <BarreFidele />
    </>
  );
}
