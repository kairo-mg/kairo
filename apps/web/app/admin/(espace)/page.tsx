import { Button } from "@kairo/ui/components/button";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminChurchIds, getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";

// V02-08 · Entrée de l'administration, MINIMALE : sans rôle d'administration dans cette communauté, on va à
// /admin/connexion. Le gabarit (barre du haut, menu) arrive avec V02-12, le choix de l'église avec V02-13.
// Ce que chaque rôle voit ensuite est décidé par la RLS : cette page ne montre aucune donnée.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.accueil");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function AdminPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const [eglises, person] = await Promise.all([getAdminChurchIds(), getCurrentPerson()]);
  if (eglises.length === 0 || person === null) redirect("/admin/connexion");

  const t = await getTranslations("admin.accueil");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4.5 px-5 py-16">
      <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
      <p className="text-item text-muted-foreground">{t("texte", { prenom: person.firstName })}</p>
      <Link
        href="/admin/invitations"
        className="text-item font-semibold text-primary underline underline-offset-4"
      >
        {t("invitations")}
      </Link>
      <form action="/auth/deconnexion" method="post">
        <input type="hidden" name="espace" value="admin" />
        <Button type="submit" variant="outline">
          {t("deconnexion")}
        </Button>
      </form>
    </main>
  );
}
