import { hasModule } from "@kairo/core";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getActiveChurchAuthority, getAdminContext } from "../../../../../lib/auth";
import { getCurrentCommunity } from "../../../../../lib/community";
import { journaliserErreur } from "../../../../../lib/journal";
import { getServerSupabase } from "../../../../../lib/supabase/server";
import { FormulaireAdmin } from "../../formulaire-admin";
import { restaurerCulte, restaurerTypeCulte } from "../actions";

// Lot H2 · Les types de cultes et les cultes à venir archivés de l'église ACTIVE, à restaurer (pasteur, super admin ;
// la base décide : archived_services, restore_service, restore_service_type). Une page à part : l'écran des cultes
// reste le même, qu'il y ait des archives ou non.
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.services.archives"),
  ]);
  return {
    title: `${t("titre")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function ArchivesCultesPage() {
  const [autorite, contexte, db] = await Promise.all([
    getActiveChurchAuthority(),
    getAdminContext(),
    getServerSupabase(),
  ]);
  if (!autorite || !contexte || !db) redirect("/admin/connexion");
  if (
    (!hasModule(contexte.modules, "presences") && !hasModule(contexte.modules, "agenda")) ||
    (!autorite.isSuperAdmin && !autorite.roles.includes("pastor"))
  )
    notFound();
  const [t, tf, format, { data, error }] = await Promise.all([
    getTranslations("admin.services.archives"),
    getTranslations("admin.formulaires"),
    getFormatter(),
    db.rpc("archived_services", { p_church: autorite.eglise.id }),
  ]);
  if (error) journaliserErreur("cultes.archives_illisibles", error, "archived_services");
  const lignes = data ?? [];
  const messages = {
    succes: t("restaure"),
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: t("deja"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };
  return (
    <>
      <Link
        prefetch={false}
        href="/admin/cultes"
        className="inline-flex min-h-button items-center self-start text-small font-semibold text-primary hover:underline"
      >
        {t("retour")}
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <p className="text-copy text-muted-foreground">{t("texte")}</p>
      </div>
      <section aria-labelledby="cultes-archives" className={CARTE}>
        <h2 id="cultes-archives" className="sr-only">
          {t("titre")}
        </h2>
        {lignes.length === 0 ? (
          <p className="text-small text-muted-foreground">{t("aucun")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {lignes.map((l) => (
              <li
                key={`${l.kind}-${l.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="text-item font-semibold text-foreground">{l.title}</span>
                  <span className="text-small text-muted-foreground">
                    {l.kind === "type"
                      ? t("type")
                      : t("culte", {
                          date: format.dateTime(new Date(l.starts_at), {
                            dateStyle: "long",
                            timeStyle: "short",
                            timeZone: autorite.eglise.timezone,
                          }),
                        })}
                  </span>
                </span>
                <FormulaireAdmin
                  action={l.kind === "type" ? restaurerTypeCulte : restaurerCulte}
                  bouton={t("restaurer")}
                  boutonNom={t("restaurerNom", { nom: l.title })}
                  variant="outline"
                  enLigne
                  messages={messages}
                >
                  <input type="hidden" name="id" value={l.id} />
                </FormulaireAdmin>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
