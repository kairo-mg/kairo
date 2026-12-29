import { EnTeteEcran } from "../../en-tete-ecran";
import { estAdresseInterne, heureCourte, telephoneLisible } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { Switch } from "@kairo/ui/components/switch";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { decrireAppareil } from "../../../../lib/admin/appareils";
import { getAdresseAConfirmer, getCurrentPerson } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { appartenanceDuFideleConnecte, egliseDuFidele } from "../../../../lib/fidele";
import { configurationPush } from "../../../../lib/push/config";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../../../admin/(espace)/formulaire-admin";
import { ConfirmerAdresse } from "../../confirmer-adresse";
import { changerAnniversaire } from "../actions";
import { enregistrerPreferences } from "./actions";
import { MotDePasse } from "./mot-de-passe";
import { deconnecterMonAppareil } from "./securite-actions";
import { ActiverNotifications } from "./activer-notifications";

// Lot 24 · Les réglages du fidèle (l'engrenage de « Moi », planche « reglages ») : pour l'instant les groupes
// « Notifications » (V06-18 : cet appareil, les types, les heures calmes) et « Aide » (installer l'application, V06-19).
// V06-26 · « Confidentialité et données » : qui voit mon anniversaire, télécharger mes données, supprimer mon compte ;
//   « Langue » : le français seulement au pilote (l'anglais et l'espagnol en 2027). Pas de thème sombre (charte).
// Lot V1b · En lignes, comme la planche : « Compte et sécurité » d'abord, puis « Notifications ».
// Le formulaire marche sans JavaScript ; seul « Recevoir sur ce téléphone » en a besoin (permission du navigateur).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.reglages");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CHOIX = [
  { nom: "announcements", icone: "megaphone" },
  { nom: "groups", icone: "users" },
  { nom: "live", icone: "live" },
  { nom: "alerts", icone: "bell" },
] as const;

export default async function ReglagesPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  // Lot E2 · Adresse pas encore confirmée (connexion directe après l'inscription) : lu dans le jeton déjà vérifié
  const [t, tv, supabase, aConfirmer] = await Promise.all([
    getTranslations("fidele.reglages"),
    getTranslations("neutre.visite"),
    getServerSupabase(),
    getAdresseAConfirmer(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, community.id) : null;
  if (supabase === null || eglise === null) notFound();
  const [{ data }, { data: sessions }, ta, format, { data: compte }, { data: etatMotDePasse }] =
    await Promise.all([
      supabase.rpc("my_notification_preferences", { p_church: eglise }),
      // Lot E4 · Ses appareils connectés (« cet appareil » d'abord)
      supabase.rpc("my_sessions"),
      getTranslations("admin.appareils"),
      getFormatter(),
      // Décision 35 · Le compte : un courriel, ou un numéro (adresse interne) ; et le mot de passe est-il choisi ?
      supabase.auth.getUser(),
      supabase.rpc("my_password_state"),
    ]);
  const appareils = [...(sessions ?? [])].sort(
    (a, b) =>
      Number(b.is_current) - Number(a.is_current) ||
      Date.parse(b.last_active_at) - Date.parse(a.last_active_at),
  );
  const p = data?.[0];
  if (p === undefined) notFound();
  const valeurs: Record<(typeof CHOIX)[number]["nom"], boolean> = {
    announcements: p.announcements,
    groups: p.groups,
    live: p.live,
    alerts: p.alerts,
  };
  const messages = {
    succes: t("preferences.fait"),
    formulaire: t("preferences.erreurFormulaire"),
    refus: t("preferences.erreur"),
    deja: t("preferences.erreur"),
    lie: t("preferences.erreur"),
    technique: t("preferences.erreur"),
    enCours: t("preferences.enCours"),
  };
  const messagesAnniversaire = {
    succes: t("donnees.anniversaire.fait"),
    formulaire: t("donnees.anniversaire.erreur"),
    refus: t("donnees.anniversaire.erreur"),
    deja: t("donnees.anniversaire.erreur"),
    lie: t("donnees.anniversaire.erreur"),
    technique: t("donnees.anniversaire.erreur"),
    enCours: t("preferences.enCours"),
  };
  const { data: moi } = await supabase
    .from("persons")
    .select("birthday_visibility, email")
    .eq("id", person.id)
    .maybeSingle();
  const anniversaire = moi?.birthday_visibility ?? "leaders";
  const courriel = moi?.email ?? "";
  const sansCourriel = estAdresseInterne(compte.user?.email);
  // Lot V1b · Les lignes de la planche (« rg-row ») : 56 px, une pastille d'icône, le libellé, la valeur à droite
  const groupe = "flex flex-col gap-2";
  const titreGroupe = "px-1 text-meta font-bold tracking-widest text-muted-foreground uppercase";
  const carte =
    "flex flex-col divide-y divide-border overflow-hidden rounded-card border border-card-line bg-card";
  const ligne =
    "flex min-h-14 items-center gap-3 px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-ring";
  const resume =
    "flex min-h-14 cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden";
  const pastille =
    "flex size-8.5 shrink-0 items-center justify-center rounded-lg bg-background text-foreground/80";
  const libelle = "text-item font-medium text-foreground";
  const valeur = "max-w-40 truncate text-small text-muted-foreground";
  const chevron =
    "size-4.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90";
  const heure = (hhmm: string) =>
    format.dateTime(new Date(`1970-01-01T${hhmm}:00Z`), {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    });

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-safe pb-tabbar">
        <EnTeteEcran titre={t("titre")} retour={{ href: "/moi", libelle: t("retour") }} />

        {/* Lot E4 · Compte et sécurité : le courriel de connexion (il ne se change pas ici, V12-24), le mot de passe
            facultatif, les appareils connectés. Lot V1b : en lignes, comme la planche ; le détail s'ouvre au toucher */}
        <section aria-labelledby="reglages-securite" className={groupe}>
          <h2 id="reglages-securite" className={titreGroupe}>
            {t("securite.titre")}
          </h2>
          <div className={carte}>
            <div className={ligne}>
              <span aria-hidden="true" className={pastille}>
                <Icon name="mail" className="size-5" />
              </span>
              {/* Le libellé au-dessus de l'adresse, sur toute la largeur : côte à côte, à 360 px, « Courriel de
                  connexion » passait sur trois lignes et l'adresse était coupée (vérification du 23 déc. 2026) */}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={libelle}>
                  {t(sansCourriel ? "securite.telephone" : "securite.courriel")}
                </span>
                <span className="truncate text-small text-muted-foreground">
                  {sansCourriel ? telephoneLisible(compte.user?.phone) : courriel}
                </span>
              </span>
            </div>
            {/* Lot V1c (décision 34) · Confirmer son adresse : facultatif, ici seulement (plus de bandeau sur l'accueil) */}
            <ConfirmerAdresse
              aConfirmer={aConfirmer}
              classeResume={resume}
              resume={
                <>
                  <span aria-hidden="true" className={pastille}>
                    <Icon name="check" className="size-5" />
                  </span>
                  <span className={`flex-1 ${libelle}`}>{t("securite.confirmerAdresse")}</span>
                  <span className={valeur}>{t("securite.facultatif")}</span>
                  <Icon name="chevron-right" aria-hidden="true" className={chevron} />
                </>
              }
            />
            <details className="group">
              <summary className={resume}>
                <span aria-hidden="true" className={pastille}>
                  <Icon name="lock" className="size-5" />
                </span>
                <span className={`flex-1 ${libelle}`}>{t("securite.motDePasse")}</span>
                <span className={valeur}>{t("securite.modifier")}</span>
                <Icon name="chevron-right" aria-hidden="true" className={chevron} />
              </summary>
              <div className="px-3.5 pb-3.5">
                <MotDePasse choisi={etatMotDePasse === "choisi"} avecCourriel={!sansCourriel} />
              </div>
            </details>
            <details className="group">
              <summary className={resume}>
                <span aria-hidden="true" className={pastille}>
                  <Icon name="device" className="size-5" />
                </span>
                <span className={`flex-1 ${libelle}`}>{t("securite.appareils")}</span>
                <span className={valeur}>{appareils.length}</span>
                <Icon name="chevron-right" aria-hidden="true" className={chevron} />
              </summary>
              <div className="flex flex-col gap-1 px-3.5 pb-2">
                <p className="text-meta text-muted-foreground">{t("securite.appareilsAide")}</p>
                <ul className="flex flex-col divide-y divide-border">
                  {appareils.map((a) => {
                    const { navigateur, systeme } = decrireAppareil(a.user_agent);
                    const nom = ta("appareil", {
                      navigateur: ta(`navigateurs.${navigateur}`),
                      systeme: ta(`systemes.${systeme}`),
                    });
                    return (
                      <li
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <span className="flex flex-col gap-0.5">
                          <span className="text-item text-foreground">{nom}</span>
                          <span className="text-meta text-muted-foreground">
                            {a.is_current
                              ? t("securite.cetAppareil")
                              : ta("activite", {
                                  date: format.dateTime(new Date(a.last_active_at), {
                                    dateStyle: "long",
                                  }),
                                })}
                          </span>
                        </span>
                        {!a.is_current && (
                          <FormulaireAdmin
                            action={deconnecterMonAppareil}
                            bouton={t("securite.deconnecter")}
                            boutonNom={t("securite.deconnecterNom", { appareil: nom })}
                            variant="outline"
                            enLigne
                            messages={{
                              succes: t("securite.deconnecte"),
                              formulaire: t("securite.erreurAppareil"),
                              refus: t("securite.erreurAppareil"),
                              deja: t("securite.erreurAppareil"),
                              lie: t("securite.erreurAppareil"),
                              technique: t("securite.erreurAppareil"),
                              enCours: t("securite.enCoursAppareil"),
                            }}
                          >
                            <input type="hidden" name="sessionId" value={a.id} />
                          </FormulaireAdmin>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </details>
          </div>
        </section>

        <section aria-labelledby="reglages-notifications" className={groupe}>
          <h2 id="reglages-notifications" className={titreGroupe}>
            {t("notifications")}
          </h2>
          <FormulaireAdmin
            action={enregistrerPreferences}
            bouton={t("preferences.enregistrer")}
            reinitialiser={false}
            auto
            messages={messages}
          >
            <input type="hidden" name="churchId" value={eglise} />
            <fieldset className={carte}>
              <legend className="sr-only">{t("preferences.types")}</legend>
              {CHOIX.map((c) => (
                <label key={c.nom} className={ligne}>
                  <span aria-hidden="true" className={pastille}>
                    <Icon name={c.icone} className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={libelle}>{t(`types.${c.nom}.titre`)}</span>
                    <span className="text-meta text-muted-foreground">
                      {t(`types.${c.nom}.detail`)}
                    </span>
                  </span>
                  <Switch name={c.nom} defaultChecked={valeurs[c.nom]} />
                </label>
              ))}
              {/* Les heures calmes : une ligne (« 22 h à 7 h »), le réglage s'ouvre au toucher */}
              <details className="group">
                <summary className={resume}>
                  <span aria-hidden="true" className={pastille}>
                    <Icon name="moon" className="size-5" />
                  </span>
                  <span className={`flex-1 ${libelle}`}>{t("calme.titre")}</span>
                  <span className={valeur}>
                    {p.quiet_hours
                      ? t("calme.valeur", {
                          debut: heure(heureCourte(p.quiet_start)),
                          fin: heure(heureCourte(p.quiet_end)),
                        })
                      : t("calme.desactivees")}
                  </span>
                  <Icon name="chevron-right" aria-hidden="true" className={chevron} />
                </summary>
                <div className="flex flex-col divide-y divide-border border-t border-border">
                  <label className={ligne}>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={libelle}>{t("calme.activer")}</span>
                      <span className="text-meta text-muted-foreground">{t("calme.detail")}</span>
                    </span>
                    <Switch name="quietHours" defaultChecked={p.quiet_hours} />
                  </label>
                  <div className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                    <label className="flex items-center gap-2 text-small text-foreground">
                      {t("calme.de")}
                      <input
                        type="time"
                        name="quietStart"
                        required
                        step={60}
                        defaultValue={heureCourte(p.quiet_start)}
                        className="min-h-button rounded-field border border-input bg-card px-3 text-item text-foreground"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-small text-foreground">
                      {t("calme.a")}
                      <input
                        type="time"
                        name="quietEnd"
                        required
                        step={60}
                        defaultValue={heureCourte(p.quiet_end)}
                        className="min-h-button rounded-field border border-input bg-card px-3 text-item text-foreground"
                      />
                    </label>
                  </div>
                  <label className={ligne}>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={libelle}>{t("calme.direct")}</span>
                      <span className="text-meta text-muted-foreground">
                        {t("calme.directDetail")}
                      </span>
                    </span>
                    <Switch name="liveDuringQuiet" defaultChecked={p.live_during_quiet} />
                  </label>
                </div>
              </details>
            </fieldset>
          </FormulaireAdmin>
          <p className="px-1.5 text-meta text-muted-foreground">{t("notes.iphone")}</p>
          <div className="flex flex-col gap-2 rounded-card border border-card-line bg-card p-4">
            <h3 className="text-item font-semibold text-foreground">{t("appareil.titre")}</h3>
            <ActiverNotifications clePublique={configurationPush()?.publique ?? null} />
          </div>
          <p className="px-1.5 text-meta text-muted-foreground">{t("notes.avis")}</p>
        </section>

        <section aria-labelledby="reglages-donnees" className={groupe}>
          <h2 id="reglages-donnees" className={titreGroupe}>
            {t("donnees.titre")}
          </h2>
          <FormulaireAdmin
            action={changerAnniversaire}
            bouton={t("donnees.anniversaire.enregistrer")}
            variant="outline"
            reinitialiser={false}
            auto
            messages={messagesAnniversaire}
          >
            <label className="flex flex-col gap-1.5 rounded-card border border-card-line bg-card p-4 text-item font-semibold text-foreground">
              {t("donnees.anniversaire.titre")}
              <select
                name="visibility"
                defaultValue={anniversaire}
                className="h-button rounded-lg border border-input bg-card px-3 text-copy font-normal"
              >
                <option value="leaders">{t("donnees.anniversaire.leaders")}</option>
                <option value="nobody">{t("donnees.anniversaire.nobody")}</option>
              </select>
              <span className="text-small font-normal text-muted-foreground">
                {t("donnees.anniversaire.aide")}
              </span>
            </label>
          </FormulaireAdmin>
          <div className="flex flex-col divide-y divide-border rounded-card border border-card-line bg-card">
            <Link
              href="/moi/donnees"
              className="flex min-h-14 items-center gap-3 px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span aria-hidden="true" className={pastille}>
                <Icon name="download" className="size-5" />
              </span>
              <span className="flex-1 text-item font-medium text-foreground">
                {t("donnees.telecharger")}
              </span>
              <Icon name="chevron-right" className="size-5 text-muted-foreground" />
            </Link>
            <Link
              prefetch={false}
              href="/confidentialite"
              className="flex min-h-14 items-center gap-3 px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span aria-hidden="true" className={pastille}>
                <Icon name="shield" className="size-5" />
              </span>
              <span className="flex-1 text-item font-medium text-foreground">
                {t("donnees.politique")}
              </span>
              <Icon name="chevron-right" className="size-5 text-muted-foreground" />
            </Link>
            <Link
              prefetch={false}
              href="/conditions"
              className="flex min-h-14 items-center gap-3 px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span aria-hidden="true" className={pastille}>
                <Icon name="layers" className="size-5" />
              </span>
              <span className="flex-1 text-item font-medium text-foreground">
                {t("donnees.conditions")}
              </span>
              <Icon name="chevron-right" className="size-5 text-muted-foreground" />
            </Link>
            <Link
              href="/moi/supprimer"
              className="flex min-h-14 items-center gap-3 px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                aria-hidden="true"
                className="flex size-8.5 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive"
              >
                <Icon name="trash" className="size-5" />
              </span>
              <span className="flex-1 text-item font-semibold text-destructive">
                {t("donnees.supprimer")}
              </span>
              <Icon name="chevron-right" className="size-5 text-muted-foreground" />
            </Link>
          </div>
        </section>

        <section aria-labelledby="reglages-langue" className={groupe}>
          <h2 id="reglages-langue" className={titreGroupe}>
            {t("langue.titre")}
          </h2>
          <div className="flex min-h-14 items-center gap-3 rounded-card border border-card-line bg-card px-3.5 py-2.5">
            <span aria-hidden="true" className={pastille}>
              <Icon name="globe" className="size-5" />
            </span>
            <span className="flex flex-1 flex-col">
              <span className={libelle}>{t("langue.francais")}</span>
              <span className="text-small text-muted-foreground">{t("langue.aide")}</span>
            </span>
          </div>
        </section>

        <section aria-labelledby="reglages-aide" className={groupe}>
          <h2 id="reglages-aide" className={titreGroupe}>
            {t("aide")}
          </h2>
          <Link
            href="/installer"
            className="flex min-h-14 items-center gap-3 rounded-card border border-card-line bg-card px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span aria-hidden="true" className={pastille}>
              <Icon name="download" className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={libelle}>{t("installer")}</span>
              <span className="text-meta text-muted-foreground">{t("installerDetail")}</span>
            </span>
            <Icon name="chevron-right" className="size-4.5 text-muted-foreground" />
          </Link>
          {/* Visite guidée · La revoir quand on veut (l'accueil la rouvre avec ?visite=1) */}
          <Link
            prefetch={false}
            href="/?visite=1"
            className="flex min-h-14 items-center gap-3 rounded-card border border-card-line bg-card px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span aria-hidden="true" className={pastille}>
              <Icon name="eye" className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={libelle}>{tv("revoir")}</span>
              <span className="text-meta text-muted-foreground">{tv("revoirDetail")}</span>
            </span>
            <Icon name="chevron-right" className="size-4.5 text-muted-foreground" />
          </Link>
          <Link
            href="/moi/avis?depuis=/moi/reglages"
            className="flex min-h-14 items-center gap-3 rounded-card border border-card-line bg-card px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span aria-hidden="true" className={pastille}>
              <Icon name="megaphone" className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={libelle}>{t("avis")}</span>
              <span className="text-meta text-muted-foreground">{t("avisDetail")}</span>
            </span>
            <Icon name="chevron-right" className="size-4.5 text-muted-foreground" />
          </Link>
        </section>
      </main>
    </>
  );
}
