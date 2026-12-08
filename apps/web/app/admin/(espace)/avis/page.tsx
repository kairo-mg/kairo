import { pageDOrigine, SEVERITES_AVIS, type SeveriteAvis } from "@kairo/core";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { envoyerAvisAdmin, trierAvis } from "./actions";

// V08-02 · « Donner mon avis » pour les responsables, et le TABLEAU DE TRI pour le super admin : chaque retour reçoit
// un niveau (bloquant, important, plus tard : fiche 0.8.0, V08-03), puis est marqué « fait » une fois traité. Les
// nouveaux d'abord, puis les bloquants. La base ne rend les retours qu'au super admin (RLS).
export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([getCurrentCommunity(), getTranslations("admin.avis")]);
  return {
    title: `${t("title")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type Retour = {
  id: string;
  person_id: string;
  page: string;
  message: string;
  severity: SeveriteAvis | null;
  status: "new" | "triaged" | "done";
  created_at: string;
};
const ORDRE: Record<string, number> = { new: 0, triaged: 1, done: 2 };
const RANG: Record<string, number> = { blocking: 0, important: 1, later: 2 };

export default async function AvisAdminPage({ searchParams }: Props) {
  const acces = await verifierAccesAdmin();
  if (!acces.ok) notFound();
  const [t, format, supabase, brut] = await Promise.all([
    getTranslations("admin.avis"),
    getFormatter(),
    getServerSupabase(),
    searchParams,
  ]);
  if (supabase === null) notFound();
  const depuis = pageDOrigine(brut.depuis, "/admin/avis");
  const messages = (succes: string) => ({
    succes,
    formulaire: t("erreurs.formulaire"),
    refus: t("erreurs.refus"),
    deja: t("erreurs.trop"),
    lie: t("erreurs.technique"),
    technique: t("erreurs.technique"),
    enCours: t("enCours"),
  });

  let retours: Retour[] = [];
  const noms = new Map<string, string>();
  if (acces.eglise.isSuperAdmin) {
    const { data } = await supabase
      .from("feedback")
      .select("id, person_id, page, message, severity, status, created_at")
      .eq("church_id", acces.eglise.id)
      .order("created_at", { ascending: false })
      .limit(200);
    // Les valeurs sont garanties par les contraintes de la table (check)
    retours = ((data ?? []) as Retour[]).sort(
      (a, b) =>
        (ORDRE[a.status] ?? 3) - (ORDRE[b.status] ?? 3) ||
        (RANG[a.severity ?? ""] ?? 3) - (RANG[b.severity ?? ""] ?? 3),
    );
    const ids = [...new Set(retours.map((r) => r.person_id))];
    if (ids.length > 0) {
      const { data: personnes } = await supabase
        .from("persons")
        .select("id, first_name, last_name")
        .in("id", ids);
      for (const p of personnes ?? []) noms.set(p.id, `${p.first_name} ${p.last_name}`);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("title")}</h1>
          <p className="text-copy text-muted-foreground">{t("intro")}</p>
        </div>
      </div>
      <section
        aria-labelledby="avis-envoyer"
        className="flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5"
      >
        <h2 id="avis-envoyer" className="text-item font-semibold text-foreground">
          {t("envoyerTitre")}
        </h2>
        <FormulaireAdmin
          action={envoyerAvisAdmin}
          bouton={t("envoyer")}
          messages={messages(t("fait"))}
        >
          <input type="hidden" name="page" value={depuis} />
          <label className="flex flex-col gap-1.5 text-small font-semibold text-foreground">
            {t("message")}
            <textarea
              name="message"
              required
              maxLength={2000}
              rows={4}
              className="rounded-lg border border-input bg-card px-3 py-2 text-copy font-normal text-foreground"
            />
            <span className="text-meta font-normal text-muted-foreground">{t("aideMessage")}</span>
          </label>
        </FormulaireAdmin>
      </section>

      {acces.eglise.isSuperAdmin && (
        <section aria-labelledby="avis-tri" className="flex min-w-0 flex-col gap-3">
          <h2 id="avis-tri" className="text-item font-semibold text-foreground">
            {t("triTitre")}
          </h2>
          {retours.length === 0 ? (
            <p className="text-small text-muted-foreground">{t("aucun")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {retours.map((r) => {
                const auteur = noms.get(r.person_id) ?? t("auteurInconnu");
                return (
                  <li
                    key={r.id}
                    className="flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-small text-muted-foreground">
                      <span className="rounded-full bg-muted px-2.5 py-0.5 font-semibold text-foreground">
                        {t(`etats.${r.status}`)}
                      </span>
                      {r.severity !== null && (
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-foreground">
                          {t(`niveaux.${r.severity}`)}
                        </span>
                      )}
                      <span>
                        {t("de", {
                          auteur,
                          date: format.dateTime(new Date(r.created_at), {
                            day: "numeric",
                            month: "long",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: acces.eglise.timezone,
                          }),
                        })}
                      </span>
                      <span className="break-all">{t("page", { page: r.page })}</span>
                    </div>
                    <p className="text-copy break-words whitespace-pre-line text-foreground">
                      {r.message}
                    </p>
                    {/* La clé suit le tri enregistré : après le rafraîchissement, le formulaire repart des valeurs
                        de la base (un champ non contrôlé ignore un nouveau defaultValue) */}
                    <FormulaireAdmin
                      key={`${r.severity}-${r.status}`}
                      action={trierAvis}
                      bouton={t("enregistrer")}
                      boutonNom={t("enregistrerPour", { auteur })}
                      messages={messages(t("trie"))}
                      enLigne
                      reinitialiser={false}
                    >
                      <input type="hidden" name="feedbackId" value={r.id} />
                      <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
                        {t("niveau")}
                        <select
                          name="severity"
                          required
                          defaultValue={r.severity ?? ""}
                          className="min-h-button rounded-lg border border-input bg-card px-3 text-copy font-normal"
                        >
                          <option value="" disabled>
                            {t("choisir")}
                          </option>
                          {SEVERITES_AVIS.map((s) => (
                            <option key={s} value={s}>
                              {t(`niveaux.${s}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex min-h-button items-center gap-2 text-small text-foreground">
                        <input
                          type="checkbox"
                          name="done"
                          value="oui"
                          defaultChecked={r.status === "done"}
                          className="size-5 accent-primary"
                        />
                        {t("traite")}
                      </label>
                    </FormulaireAdmin>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
