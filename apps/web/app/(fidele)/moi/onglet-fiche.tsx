import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { getServerSupabase } from "../../../lib/supabase/server";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { modifierFiche } from "./actions";

// V06-25 · « Fiche » (planche « fiche », onglet Fiche) : mes informations, modifiables (prénom, nom, sexe, naissance,
// téléphone ; le courriel sert à la connexion et ne se change pas ici), mes groupes, mes églises. Le téléchargement des
// données et la suppression du compte sont dans les Réglages (V06-26).
type Eglise = { name: string; status: string; home: boolean; joined_at: string };

// fuseau : celui de l'église (la carte de membre, déjà lue par la page « Moi »)
export async function OngletFiche({ eglise, fuseau }: { eglise: string; fuseau: string }) {
  const [t, ts, format, supabase] = await Promise.all([
    getTranslations("fidele.moi.fiche"),
    getTranslations("fidele.moi.carte.statut"),
    getFormatter(),
    getServerSupabase(),
  ]);
  if (supabase === null) return null;
  const { data } = await supabase.rpc("my_profile", { p_church: eglise });
  const f = data?.[0];
  if (f === undefined) return null;
  const eglises = (Array.isArray(f.churches) ? f.churches : []) as Eglise[];
  const messages = {
    succes: t("fait"),
    formulaire: t("erreurFormulaire"),
    refus: t("erreur"),
    deja: t("erreur"),
    lie: t("erreur"),
    technique: t("erreur"),
    enCours: t("enCours"),
  };
  const champ =
    "h-button rounded-lg border border-input bg-card px-3 text-copy font-normal text-foreground";
  const libelle = "flex flex-col gap-1.5 text-small font-semibold text-foreground";

  return (
    <>
      <section
        aria-labelledby="fiche-infos"
        className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
      >
        <h2 id="fiche-infos" className="text-title font-bold text-foreground">
          {t("titre")}
        </h2>
        <dl className="flex flex-col divide-y divide-border">
          {[
            [t("tribu"), f.tribe ?? t("aucune")],
            [t("departements"), f.departments.length ? format.list(f.departments) : t("aucun")],
            [t("courriel"), f.email ?? t("nonRenseigne")],
          ].map(([cle, valeur]) => (
            <div key={cle} className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-small text-muted-foreground">{cle}</dt>
              <dd className="text-right text-copy font-medium text-foreground">{valeur}</dd>
            </div>
          ))}
        </dl>
        <p className="text-meta text-muted-foreground">{t("courrielAide")}</p>
      </section>

      <FormulaireAdmin
        action={modifierFiche}
        bouton={t("enregistrer")}
        reinitialiser={false}
        messages={messages}
      >
        <fieldset className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4">
          <legend className="sr-only">{t("modifier")}</legend>
          <h2 className="text-title font-bold text-foreground">{t("modifier")}</h2>
          <label className={libelle}>
            {t("prenom")}
            <input
              name="firstName"
              required
              maxLength={100}
              defaultValue={f.first_name}
              className={champ}
            />
          </label>
          <label className={libelle}>
            {t("nom")}
            <input
              name="lastName"
              required
              maxLength={100}
              defaultValue={f.last_name}
              className={champ}
            />
          </label>
          <label className={libelle}>
            {t("sexe")}
            <select name="sex" defaultValue={f.sex ?? ""} className={champ}>
              <option value="">{t("nonPrecise")}</option>
              <option value="female">{t("femme")}</option>
              <option value="male">{t("homme")}</option>
            </select>
          </label>
          <label className={libelle}>
            {t("naissance")}
            <input
              type="date"
              name="birthDate"
              defaultValue={f.birth_date ?? ""}
              className={champ}
            />
          </label>
          <label className={libelle}>
            {t("telephone")}
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              maxLength={20}
              defaultValue={f.phone ?? ""}
              className={champ}
            />
          </label>
        </fieldset>
      </FormulaireAdmin>

      <section
        aria-labelledby="fiche-eglises"
        className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
      >
        <h2 id="fiche-eglises" className="text-title font-bold text-foreground">
          {t("eglises")}
        </h2>
        {eglises.map((e) => (
          <div key={e.name} className="flex flex-col">
            <span className="text-item font-semibold text-foreground">{e.name}</span>
            <span className="text-small text-muted-foreground">
              {t(e.home ? "origine" : "autre", {
                statut: ts(e.status as never),
                date: format.dateTime(new Date(e.joined_at), {
                  month: "long",
                  year: "numeric",
                  timeZone: fuseau,
                }),
              })}
            </span>
          </div>
        ))}
      </section>

      <Link
        prefetch={false}
        href="/moi/reglages"
        className="flex min-h-button items-center rounded-card border border-card-line bg-card p-4 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {t("versReglages")}
      </Link>
    </>
  );
}
