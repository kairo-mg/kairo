import { Input } from "@kairo/ui/components/input";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { decrireAppareil } from "../../../../lib/admin/appareils";
import { getAdminContext } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { changerMonMotDePasse, modifierMonProfil } from "./actions";
import { CodesDeSecours } from "./codes-de-secours";

// Lot G2 · « Mon compte » (le menu du rond aux initiales) : le profil, la sécurité (mot de passe et codes de secours,
// après le code de l'application ; connexions récentes), mes accès et mes données (rôles, journal de mes consultations
// sensibles, téléchargement). Chaque lecture passe par la base, qui ne rend que ce qui est à la personne connectée.
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-6";
const ETIQUETTE = "flex flex-col gap-1.5 text-small font-semibold text-foreground";
const ROLES: Record<string, string> = {
  pastor: "pastor",
  treasurer: "treasurer",
  super_admin: "superAdmin",
  media: "media",
  welcome: "welcome",
  tribe_leader: "tribeLeader",
  dept_leader: "deptLeader",
};
// La clé de traduction de chaque sorte de lecture (camelCase, convention des messages)
const SORTES = {
  pastoral_notes: "pastoralNotes",
  pastoral_visits: "pastoralVisits",
  donations: "donations",
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.compte"),
  ]);
  return {
    title: `${t("titre")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function ComptePage() {
  const [acces, contexte, supabase] = await Promise.all([
    verifierAccesAdmin(),
    getAdminContext(),
    getServerSupabase(),
  ]);
  if (!acces.ok || contexte === null || supabase === null) redirect("/admin/connexion");
  const { eglise } = acces;
  const [t, tf, tr, ta, format, utilisateur, profil, sessions, lectures] = await Promise.all([
    getTranslations("admin.compte"),
    getTranslations("admin.formulaires"),
    getTranslations("admin.roles.nomsRoles"),
    getTranslations("admin.appareils"),
    getFormatter(),
    supabase.auth.getUser(),
    supabase.rpc("my_profile", { p_church: eglise.id }),
    supabase.rpc("my_sessions"),
    supabase.rpc("my_sensitive_reads", { p_church: eglise.id }),
  ]);
  if (lectures.error !== null)
    journaliserErreur("compte.journal_illisible", lectures.error, "my_sensitive_reads");
  const fiche = profil.data?.[0];
  const email = utilisateur.data.user?.email ?? "";
  const date = (valeur: string) =>
    format.dateTime(new Date(valeur), {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: eglise.timezone,
    });
  const recentes = [...(sessions.data ?? [])]
    .sort((a, b) => Date.parse(b.last_active_at) - Date.parse(a.last_active_at))
    .slice(0, 5);
  const messages = (
    succes: string,
    extra: Partial<Record<"refus" | "lie" | "formulaire", string>> = {},
  ) => ({
    succes,
    formulaire: extra.formulaire ?? tf("erreurFormulaire"),
    refus: extra.refus ?? tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: extra.lie ?? tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  });

  return (
    <>
      <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="compte-profil" className={CARTE}>
          <h2 id="compte-profil" className="text-title font-semibold text-foreground">
            {t("profil.titre")}
          </h2>
          <FormulaireAdmin
            action={modifierMonProfil}
            bouton={t("profil.enregistrer")}
            reinitialiser={false}
            messages={messages(t("profil.fait"))}
          >
            <label className={ETIQUETTE}>
              {t("profil.prenom")}
              <Input
                name="firstName"
                required
                maxLength={100}
                defaultValue={fiche?.first_name ?? ""}
              />
            </label>
            <label className={ETIQUETTE}>
              {t("profil.nom")}
              <Input
                name="lastName"
                required
                maxLength={100}
                defaultValue={fiche?.last_name ?? ""}
              />
            </label>
            <label className={ETIQUETTE}>
              {t("profil.telephone")}
              <Input
                name="phone"
                type="tel"
                inputMode="tel"
                maxLength={20}
                defaultValue={fiche?.phone ?? ""}
              />
            </label>
          </FormulaireAdmin>
          <dl className="text-small">
            <dt className="font-semibold text-foreground">{t("profil.courriel")}</dt>
            <dd className="break-all text-muted-foreground">{email}</dd>
            <dd className="text-meta text-muted-foreground">{t("profil.courrielAide")}</dd>
            <dt className="pt-2 font-semibold text-foreground">{t("profil.langue")}</dt>
            <dd className="text-muted-foreground">{t("profil.francais")}</dd>
          </dl>
        </section>

        <section aria-labelledby="compte-securite" className={CARTE}>
          <h2 id="compte-securite" className="text-title font-semibold text-foreground">
            {t("securite.titre")}
          </h2>
          <h3 className="text-item font-bold text-foreground">{t("securite.motDePasse")}</h3>
          <FormulaireAdmin
            action={changerMonMotDePasse}
            bouton={t("securite.changer")}
            messages={messages(t("securite.fait"), {
              formulaire: t("securite.erreurFormulaire"),
              refus: t("securite.codeIncorrect"),
              lie: t("securite.bloque"),
            })}
          >
            <label className={ETIQUETTE}>
              {t("securite.code")}
              <Input
                name="code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
              />
            </label>
            <label className={ETIQUETTE}>
              {t("securite.nouveau")}
              <Input
                name="password"
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
              />
            </label>
            <label className={ETIQUETTE}>
              {t("securite.confirmation")}
              <Input
                name="confirmation"
                type="password"
                required
                minLength={12}
                autoComplete="new-password"
              />
            </label>
          </FormulaireAdmin>
          <h3 className="border-t border-border pt-4 text-item font-bold text-foreground">
            {t("codes.titre")}
          </h3>
          <CodesDeSecours />
        </section>

        <section aria-labelledby="compte-connexions" className={CARTE}>
          <h2 id="compte-connexions" className="text-title font-semibold text-foreground">
            {t("connexions.titre")}
          </h2>
          <ul className="flex flex-col divide-y divide-border">
            {recentes.map((s) => {
              const { navigateur, systeme } = decrireAppareil(s.user_agent);
              return (
                <li key={s.id} className="flex flex-col gap-0.5 py-2.5">
                  <span className="text-item font-semibold text-foreground">
                    {ta("appareil", {
                      navigateur: ta(`navigateurs.${navigateur}`),
                      systeme: ta(`systemes.${systeme}`),
                    })}
                    {s.is_current && (
                      <span className="ml-2 text-meta font-normal text-muted-foreground">
                        {ta("cetAppareil")}
                      </span>
                    )}
                  </span>
                  <span className="text-small text-muted-foreground">
                    {ta("activite", { date: date(s.last_active_at) })}
                  </span>
                </li>
              );
            })}
          </ul>
          <Link
            prefetch={false}
            href="/admin/appareils"
            className="inline-flex min-h-button items-center self-start text-small font-semibold text-primary underline"
          >
            {t("connexions.gerer")}
          </Link>
        </section>

        <section aria-labelledby="compte-acces" className={CARTE}>
          <h2 id="compte-acces" className="text-title font-semibold text-foreground">
            {t("acces.titre")}
          </h2>
          <p className="text-small text-foreground">
            {t("acces.roles", {
              eglise: eglise.name,
              roles:
                [...(contexte.activeChurch?.isSuperAdmin ? ["super_admin"] : []), ...contexte.roles]
                  .filter((r, i, liste) => liste.indexOf(r) === i)
                  .map((r) => (ROLES[r] ? tr(ROLES[r] as "pastor") : r))
                  .join(", ") || t("acces.aucun"),
            })}
          </p>
          <h3 className="text-item font-bold text-foreground">{t("acces.journal")}</h3>
          <p className="text-small text-muted-foreground">{t("acces.journalAide")}</p>
          {(lectures.data ?? []).length === 0 ? (
            <p className="text-small text-muted-foreground">{t("acces.journalVide")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border text-small">
              {(lectures.data ?? []).map((l) => (
                <li key={`${l.day}-${l.kind}`} className="flex justify-between gap-2 py-2">
                  <span>
                    {t("acces.ligne", {
                      date: format.dateTime(new Date(`${l.day}T12:00:00Z`), {
                        dateStyle: "long",
                        timeZone: "UTC",
                      }),
                      sorte: t(`acces.sortes.${SORTES[l.kind as keyof typeof SORTES] ?? "autre"}`),
                    })}
                  </span>
                  <span className="tabular-nums">{t("acces.lectures", { count: l.reads })}</span>
                </li>
              ))}
            </ul>
          )}
          <Link
            prefetch={false}
            href="/moi/donnees"
            className="inline-flex min-h-button items-center self-start text-small font-semibold text-primary underline"
          >
            {t("acces.telecharger")}
          </Link>
        </section>
      </div>
    </>
  );
}
