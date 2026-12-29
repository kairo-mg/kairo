import { ajouterJours, dateCivile, hasModule } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";

// V07-09 · « Exports » : les présences (pasteur, super admin, module Présences) et les dons (trésorier, pasteur, super
// admin, module Dons ; le donateur seulement si le rôle le permet) d'une période, en Excel. Chaque export est journalisé
// par la base (qui, quoi, quand, filtres) ; la page montre les derniers (le super admin et le pasteur principal voient
// ceux de l'église, chacun les siens). Les notes pastorales ne sont jamais exportées.
const CARTE = "flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5";
// La planche (.kx .field) : libellé de 12 px, graisse 500, au-dessus du champ
const CHAMP = "flex flex-col gap-1.5 text-meta font-medium text-foreground";

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.exports"),
  ]);
  return {
    title: `${t("title")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function ExportsPage() {
  const [acces, autorite, supabase] = await Promise.all([
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getServerSupabase(),
  ]);
  if (!acces.ok || supabase === null || autorite === null) notFound();
  const eglise = acces.eglise;
  const { data: modules } = await supabase.rpc("church_modules", { p_church: eglise.id });
  const actifs = (modules ?? []).filter((m) => m.enabled).map((m) => m.module_key);
  const pasteurOuAdmin = autorite.isSuperAdmin || autorite.roles.includes("pastor");
  const presences = hasModule(actifs, "presences") && pasteurOuAdmin;
  const dons =
    hasModule(actifs, "donations") && (pasteurOuAdmin || autorite.roles.includes("treasurer"));
  if (!presences && !dons) notFound();

  const [t, format, { data: journal }] = await Promise.all([
    getTranslations("admin.exports"),
    getFormatter(),
    supabase
      .from("data_exports")
      .select("id,kind,filters,row_count,exported_at")
      .eq("church_id", eglise.id)
      .order("exported_at", { ascending: false })
      .limit(10),
  ]);
  const aujourdhui = dateCivile(new Date(), eglise.timezone);
  const debut = ajouterJours(aujourdhui, -30);
  const formulaire = (type: "presences" | "dons") => (
    <section
      className="flex flex-wrap items-end justify-between gap-4 py-4 first:pt-0 last:pb-0"
      aria-labelledby={`export-${type}`}
    >
      <div className="flex min-w-60 flex-1 flex-col gap-1 self-center">
        <h2 id={`export-${type}`} className="text-item font-semibold text-foreground">
          {t(`${type}.titre`)}
        </h2>
        <p className="text-small text-muted-foreground">{t(`${type}.texte`)}</p>
      </div>
      <form
        action={`/admin/exports/${type}`}
        method="post"
        className="flex flex-wrap items-end gap-3"
      >
        <div className="flex flex-wrap items-end gap-2.5">
          <label className={CHAMP}>
            {t("du")}
            <Input
              type="date"
              name="du"
              defaultValue={debut}
              max={aujourdhui}
              required
              className="w-34"
            />
          </label>
          <label className={CHAMP}>
            {t("au")}
            <Input
              type="date"
              name="au"
              defaultValue={aujourdhui}
              max={aujourdhui}
              required
              className="w-34"
            />
          </label>
        </div>
        <Button type="submit" variant="outline">
          <Icon name="download" className="size-4.5" />
          {t(`${type}.bouton`)}
        </Button>
      </form>
    </section>
  );

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("title")}</h1>
          <p className="text-copy text-muted-foreground">{t("intro")}</p>
        </div>
      </div>
      <div className={`${CARTE} divide-y divide-border`}>
        {presences && formulaire("presences")}
        {dons && formulaire("dons")}
      </div>
      <section className={CARTE} aria-labelledby="export-journal">
        <h2 id="export-journal" className="text-title font-semibold text-foreground">
          {t("journal")}
        </h2>
        {(journal ?? []).length === 0 ? (
          <p className="text-small text-muted-foreground">{t("journalVide")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {(journal ?? []).map((e) => {
              const filtres = (e.filters ?? {}) as { from?: string; to?: string };
              return (
                <li
                  key={e.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-copy"
                >
                  <span className="font-semibold text-foreground">
                    {t("entree", {
                      type: t(e.kind === "donations" ? "type.donations" : "type.attendances"),
                      du: filtres.from ?? "",
                      au: filtres.to ?? "",
                    })}
                  </span>
                  <span className="text-small text-muted-foreground">
                    {t("ligne", {
                      lignes: e.row_count,
                      quand: format.dateTime(new Date(e.exported_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: eglise.timezone,
                      }),
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
