import { ajouterJours } from "@kairo/core";
import { Input } from "@kairo/ui/components/input";
import { getFormatter, getTranslations } from "next-intl/server";
import type { SessionClient } from "@kairo/db";
import { FormulaireAdmin } from "../formulaire-admin";
import { enregistrerDonNominatif, enregistrerQuetes } from "./actions";

// V07-04 · La saisie, pour le trésorier : les quêtes d'un culte (un montant par catégorie, un mode) et un don nominatif
// (le donateur trouvé par son nom : donor_directory, noms seulement). Montants saisis « 1 234,56 », convertis en
// cents par le serveur (Zod) ; la base revérifie tout et décide (trésorier seul).
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";
const CHAMP = "flex min-w-0 flex-1 flex-col gap-1.5 text-meta font-medium text-foreground";
const SELECT =
  "h-button rounded-lg border border-input bg-card px-3 text-copy font-normal text-foreground";
type Option = { id: string; name: string };

export async function SaisieDons({
  supabase,
  eglise,
  timeZone,
  aujourdhui,
  categories,
  modes,
  recherche,
}: {
  supabase: SessionClient;
  eglise: string;
  timeZone: string;
  aujourdhui: string;
  categories: Option[];
  modes: Option[];
  recherche: string;
}) {
  const [t, tf, format] = await Promise.all([
    getTranslations("admin.dons.saisie"),
    getTranslations("admin.formulaires"),
    getFormatter(),
  ]);
  // Les cultes des 60 derniers jours (le plus récent d'abord)
  const [{ data: cultes }, { data: donateurs }] = await Promise.all([
    supabase
      .from("services")
      .select("id,title,starts_at")
      .eq("church_id", eglise)
      .is("archived_at", null)
      .lte("starts_at", new Date().toISOString())
      .gte("starts_at", ajouterJours(aujourdhui, -60))
      .order("starts_at", { ascending: false })
      .limit(20),
    recherche.trim().length >= 2
      ? supabase.rpc("donor_directory", { p_church: eglise, p_query: recherche })
      : Promise.resolve({ data: null }),
  ]);
  const messages = (succes: string) => ({
    succes,
    formulaire: t("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  });
  const quand = (instant: string) =>
    format.dateTime(new Date(instant), {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    });

  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
      <section className={CARTE} aria-labelledby="dons-quetes">
        <h2 id="dons-quetes" className="text-item font-semibold text-foreground">
          {t("quetes")}
        </h2>
        {(cultes ?? []).length === 0 || categories.length === 0 || modes.length === 0 ? (
          <p className="text-small text-muted-foreground">{t("quetesImpossible")}</p>
        ) : (
          <FormulaireAdmin
            action={enregistrerQuetes}
            bouton={t("quetesBouton")}
            messages={messages(t("quetesFait"))}
          >
            <label className={CHAMP}>
              {t("culte")}
              <select name="serviceId" required className={SELECT}>
                {(cultes ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {t("culteOption", { titre: c.title, quand: quand(c.starts_at) })}
                  </option>
                ))}
              </select>
            </label>
            <label className={CHAMP}>
              {t("mode")}
              <select name="methodId" required className={SELECT}>
                {modes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-meta font-medium text-foreground">{t("montants")}</legend>
              {categories.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center justify-between gap-3 text-copy text-foreground"
                >
                  {c.name}
                  <Input
                    name={`montant:${c.id}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={t("montantExemple")}
                    className="max-w-40 text-right"
                  />
                </label>
              ))}
              <span className="text-meta text-muted-foreground">{t("montantsAide")}</span>
            </fieldset>
          </FormulaireAdmin>
        )}
      </section>

      <section className={CARTE} aria-labelledby="dons-nominatif">
        <h2 id="dons-nominatif" className="text-item font-semibold text-foreground">
          {t("nominatif")}
        </h2>
        <p className="text-small text-muted-foreground">{t("nominatifAide")}</p>
        <form method="get" role="search" className="flex items-end gap-2">
          <label className={CHAMP}>
            {t("donateur")}
            <Input name="donateur" defaultValue={recherche} minLength={2} maxLength={80} />
          </label>
          <button
            type="submit"
            data-touche="contour"
            className="inline-flex min-h-button items-center rounded-button border border-primary px-4 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("chercher")}
          </button>
        </form>
        {donateurs !== null && (donateurs ?? []).length === 0 && (
          <p className="text-small text-muted-foreground">{t("aucunDonateur")}</p>
        )}
        {(donateurs ?? []).length > 0 && categories.length > 0 && modes.length > 0 && (
          <FormulaireAdmin
            action={enregistrerDonNominatif}
            bouton={t("nominatifBouton")}
            messages={messages(t("nominatifFait"))}
          >
            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-small font-semibold text-foreground">{t("choisir")}</legend>
              {(donateurs ?? []).map((d, i) => (
                <label
                  key={d.person_id}
                  className="flex min-h-button items-center gap-3 text-copy text-foreground"
                >
                  <input
                    type="radio"
                    name="personId"
                    value={d.person_id}
                    required
                    defaultChecked={i === 0}
                    className="size-5 accent-primary"
                  />
                  {d.first_name} {d.last_name}
                </label>
              ))}
            </fieldset>
            <label className={CHAMP}>
              {t("categorie")}
              <select name="categoryId" required className={SELECT}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={CHAMP}>
              {t("mode")}
              <select name="methodId" required className={SELECT}>
                {modes.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={CHAMP}>
              {t("montant")}
              <Input
                name="montant"
                required
                inputMode="decimal"
                autoComplete="off"
                placeholder={t("montantExemple")}
              />
            </label>
            <label className={CHAMP}>
              {t("date")}
              <Input type="date" name="date" required defaultValue={aujourdhui} max={aujourdhui} />
            </label>
          </FormulaireAdmin>
        )}
      </section>
    </div>
  );
}
