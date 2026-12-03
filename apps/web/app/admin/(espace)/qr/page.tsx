import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { qrDeLEntree } from "./actions";
import { QrTournant } from "./qr-tournant";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V03-01 · « QR de l'entrée » : le code à afficher à l'entrée (écran de l'accueil ou projecteur), qui change toutes les
// 30 secondes. Accueil, pasteur et super admin de l'église active (la base le vérifie : church_entry_slug).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.qr");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{ culte?: string }>;
}) {
  const autorite = await getActiveChurchAuthority();
  if (autorite === null) redirect("/admin/connexion");
  const t = await getTranslations("admin.qr");
  const { culte } = await searchParams;
  const qr = await qrDeLEntree(culte);
  // La RLS et le filtre d'église empêchent de projeter le culte d'une autre assemblée.
  const supabase = await getServerSupabase();
  const service =
    qr.etat === "pret" && culte && supabase
      ? (
          await supabase
            .from("services")
            .select("title")
            .eq("id", culte)
            .eq("church_id", autorite.eglise.id)
            .is("archived_at", null)
            .maybeSingle()
        ).data
      : null;

  return (
    <>
      <h1 className="text-display font-semibold text-foreground">{t("titre")}</h1>
      <p className="text-item leading-normal text-muted-foreground">{t("texte")}</p>
      <section className="flex flex-col items-center gap-4 rounded-card border border-card-line bg-card p-6">
        {qr.etat === "pret" ? (
          <QrTournant
            initial={qr}
            serviceId={culte}
            alt={t("image", { eglise: autorite.eglise.name })}
            aide={t("renouvele")}
            church={autorite.eglise.name}
            title={service?.title}
          />
        ) : (
          <p className="text-item text-muted-foreground">
            {qr.etat === "indisponible" ? t("indisponible") : t("reserve")}
          </p>
        )}
      </section>
    </>
  );
}
