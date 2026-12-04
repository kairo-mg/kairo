import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { decrireAppareil } from "../../../../lib/admin/appareils";
import { getActiveChurch } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { deconnecterAppareil, deconnecterLesAutres } from "./actions";
import { FormulaireAppareil } from "./formulaire-appareil";

// V02-16 · Mes appareils : les sessions de la personne connectée (my_sessions : les siennes seulement, sans adresse
// IP), « cet appareil » en premier, et la déconnexion à distance d'un appareil ou de tous les autres.
// Les dates sont affichées dans le FUSEAU DE L'ÉGLISE active (règle 7).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.appareils");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function AppareilsPage() {
  const [supabase, eglise] = await Promise.all([getServerSupabase(), getActiveChurch()]);
  if (supabase === null || eglise === null) redirect("/admin/connexion");
  const [t, format] = await Promise.all([getTranslations("admin.appareils"), getFormatter()]);

  const { data, error } = await supabase.rpc("my_sessions");
  if (error !== null) journaliserErreur("appareils.liste_illisible", error, "my_sessions");
  // « Cet appareil » d'abord, puis du plus récent au plus ancien
  const sessions = [...(data ?? [])].sort(
    (a, b) =>
      Number(b.is_current) - Number(a.is_current) ||
      Date.parse(b.last_active_at) - Date.parse(a.last_active_at),
  );
  const date = (valeur: string) =>
    format.dateTime(new Date(valeur), {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: eglise.timezone,
    });

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <p className="text-copy text-muted-foreground">{t("texte")}</p>
      </div>
      <section
        aria-labelledby="appareils-liste"
        className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5"
      >
        <h2 id="appareils-liste" className="text-title font-semibold text-foreground">
          {t("titreListe")}
        </h2>
        <ul className="flex flex-col divide-y divide-border">
          {sessions.map((session) => {
            const { navigateur, systeme } = decrireAppareil(session.user_agent);
            const nom = t("appareil", {
              navigateur: t(`navigateurs.${navigateur}`),
              systeme: t(`systemes.${systeme}`),
            });
            return (
              <li
                key={session.id}
                className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-item font-semibold text-foreground">
                    {nom}
                    {session.is_current && (
                      <span className="ml-2 rounded-chip bg-surface-muted/40 px-2 py-0.5 text-meta font-medium text-foreground">
                        {t("cetAppareil")}
                      </span>
                    )}
                  </span>
                  <span className="text-small text-muted-foreground">
                    {t("activite", { date: date(session.last_active_at) })}
                  </span>
                  <span className="text-meta text-muted-foreground">
                    {t("depuis", { date: date(session.created_at) })}
                  </span>
                </div>
                {!session.is_current && (
                  <FormulaireAppareil
                    action={deconnecterAppareil}
                    bouton={t("deconnecter")}
                    boutonNom={t("deconnecterNom", { appareil: nom })}
                  >
                    <input type="hidden" name="sessionId" value={session.id} />
                  </FormulaireAppareil>
                )}
              </li>
            );
          })}
        </ul>
        {sessions.length > 1 && (
          <FormulaireAppareil action={deconnecterLesAutres} bouton={t("deconnecterAutres")} />
        )}
      </section>
    </>
  );
}
