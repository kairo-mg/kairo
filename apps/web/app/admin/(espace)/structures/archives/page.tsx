import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../../lib/auth";
import { getCurrentCommunity } from "../../../../../lib/community";
import { getServerSupabase } from "../../../../../lib/supabase/server";
import { FormulaireAdmin } from "../../formulaire-admin";
import { restaurerGroupe } from "../actions";

// Lot H2 · Les tribus et départements archivés de l'église ACTIVE, à restaurer (super admin, pasteur principal, comme
// l'archivage ; la base décide : restore_group). Une page à part : l'écran principal reste le même, qu'il y ait des
// archives ou non.
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.structures.archives"),
  ]);
  return {
    title: `${t("titre")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function ArchivesGroupesPage() {
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) redirect("/admin/connexion");
  if (!autorite.isSuperAdmin && !autorite.isPrincipalPastor) notFound();
  const { eglise } = autorite;
  const [t, tf, { data: tribus }, { data: departements }] = await Promise.all([
    getTranslations("admin.structures.archives"),
    getTranslations("admin.formulaires"),
    supabase
      .from("tribes")
      .select("id, name")
      .eq("church_id", eglise.id)
      .not("archived_at", "is", null)
      .order("name"),
    supabase
      .from("departments")
      .select("id, name")
      .eq("church_id", eglise.id)
      .not("archived_at", "is", null)
      .order("name"),
  ]);
  const archives = [
    ...(tribus ?? []).map((g) => ({ ...g, type: "tribe" as const })),
    ...(departements ?? []).map((g) => ({ ...g, type: "department" as const })),
  ];
  return (
    <>
      <Link
        prefetch={false}
        href="/admin/structures"
        className="inline-flex min-h-button items-center self-start text-small font-semibold text-primary hover:underline"
      >
        {t("retour")}
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <p className="text-copy text-muted-foreground">{t("texte")}</p>
      </div>
      <section aria-labelledby="groupes-archives" className={CARTE}>
        <h2 id="groupes-archives" className="sr-only">
          {t("titre")}
        </h2>
        {archives.length === 0 ? (
          <p className="text-small text-muted-foreground">{t("aucun")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {archives.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="flex flex-col gap-0.5">
                  <span className="text-item font-semibold text-foreground">{g.name}</span>
                  <span className="text-small text-muted-foreground">
                    {t(g.type === "tribe" ? "tribu" : "departement")}
                  </span>
                </span>
                <FormulaireAdmin
                  action={restaurerGroupe}
                  bouton={t("restaurer")}
                  boutonNom={t("restaurerNom", { nom: g.name })}
                  variant="outline"
                  enLigne
                  messages={{
                    succes: t("restaure"),
                    formulaire: tf("erreurFormulaire"),
                    refus: tf("erreurRefus"),
                    deja: t("deja"),
                    lie: tf("erreurTechnique"),
                    technique: tf("erreurTechnique"),
                    enCours: tf("enCours"),
                  }}
                >
                  <input type="hidden" name="type" value={g.type} />
                  <input type="hidden" name="groupId" value={g.id} />
                </FormulaireAdmin>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
