import type { SessionClient } from "@kairo/db";
import { Input } from "@kairo/ui/components/input";
import { getFormatter, getTranslations } from "next-intl/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { retirerDon } from "./actions";

// V07-03, V07-04 · Les totaux par catégorie (sans aucun nom) et le registre d'une période : chacun voit ce que la base
// lui permet (donation_register : le nom du donateur seulement à qui lit les dons nominatifs). Le trésorier retire un
// don saisi par erreur (archivé, jamais effacé).
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-border bg-card p-5";

export async function RegistreDons({
  supabase,
  eglise,
  du,
  au,
  tresorier,
}: {
  supabase: SessionClient;
  eglise: string;
  du: string;
  au: string;
  tresorier: boolean;
}) {
  const [t, tf, format] = await Promise.all([
    getTranslations("admin.dons.registre"),
    getTranslations("admin.formulaires"),
    getFormatter(),
  ]);
  const [{ data: totaux }, { data: lignes }] = await Promise.all([
    supabase.rpc("donation_totals", { p_church: eglise, p_from: du, p_to: au }),
    supabase.rpc("donation_register", { p_church: eglise, p_from: du, p_to: au }),
  ]);
  // Des cents entiers, affichés dans la devise de l'église et la langue de l'application
  const montant = (cents: number, devise: string) =>
    format.number(cents / 100, {
      style: "currency",
      currency: devise,
      currencyDisplay: "narrowSymbol",
    });
  // Lot D3 · La rangée d'indicateurs de la planche (« dons ») : le total de la période (par devise), puis chaque
  // catégorie. Rien de nouveau n'est lu : ce sont les totaux déjà rendus par donation_totals.
  const parDevise = new Map<string, number>();
  for (const l of totaux ?? [])
    parDevise.set(l.currency, (parDevise.get(l.currency) ?? 0) + Number(l.total_cents));
  const jour = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const messages = {
    succes: t("retire"),
    formulaire: tf("erreurTechnique"),
    refus: tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };

  return (
    <section className={CARTE} aria-labelledby="dons-registre">
      <h2 id="dons-registre" className="text-item font-semibold text-foreground">
        {t("titre")}
      </h2>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
          {t("du")}
          <Input type="date" name="du" defaultValue={du} required />
        </label>
        <label className="flex flex-col gap-1 text-small font-semibold text-foreground">
          {t("au")}
          <Input type="date" name="au" defaultValue={au} required />
        </label>
        <button
          type="submit"
          className="inline-flex min-h-button items-center rounded-lg border border-primary px-4 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("afficher")}
        </button>
      </form>

      {(totaux ?? []).length > 0 && (
        <ul aria-label={t("indicateurs")} className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[...parDevise].map(([devise, cents]) => (
            <li
              key={`total-${devise}`}
              className="flex flex-col gap-1 rounded-card border-2 border-primary p-4"
            >
              <span className="text-small text-muted-foreground">{t("totalPeriode")}</span>
              <span className="text-title font-bold text-brand-dark tabular-nums">
                {montant(cents, devise)}
              </span>
            </li>
          ))}
          {(totaux ?? []).map((l) => (
            <li
              key={`indicateur-${l.category_id}-${l.currency}`}
              className="flex flex-col gap-1 rounded-card border border-border p-4"
            >
              <span className="truncate text-small text-muted-foreground">{l.category_name}</span>
              <span className="text-title font-semibold text-foreground tabular-nums">
                {montant(Number(l.total_cents), l.currency)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-96 text-left text-copy">
          <caption className="pb-2 text-left text-small font-semibold text-foreground">
            {t("totaux")}
          </caption>
          <thead className="text-small text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 font-semibold">
                {t("categorie")}
              </th>
              <th scope="col" className="py-2 text-right font-semibold">
                {t("quetes")}
              </th>
              <th scope="col" className="py-2 text-right font-semibold">
                {t("nominatifs")}
              </th>
              <th scope="col" className="py-2 text-right font-semibold">
                {t("total")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(totaux ?? []).length === 0 && (
              <tr>
                <td colSpan={4} className="py-3 text-small text-muted-foreground">
                  {t("aucunDon")}
                </td>
              </tr>
            )}
            {(totaux ?? []).map((l) => (
              <tr key={`${l.category_id}-${l.currency}`}>
                <th scope="row" className="py-2 font-semibold text-foreground">
                  {l.category_name}
                </th>
                <td className="py-2 text-right tabular-nums">
                  {montant(Number(l.offerings_cents), l.currency)}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {montant(Number(l.named_cents), l.currency)}
                </td>
                <td className="py-2 text-right font-semibold tabular-nums">
                  {montant(Number(l.total_cents), l.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-xl text-left text-copy">
          <caption className="pb-2 text-left text-small font-semibold text-foreground">
            {t("detail")}
          </caption>
          <thead className="text-small text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 font-semibold">
                {t("date")}
              </th>
              <th scope="col" className="py-2 font-semibold">
                {t("categorie")}
              </th>
              <th scope="col" className="py-2 font-semibold">
                {t("mode")}
              </th>
              <th scope="col" className="py-2 font-semibold">
                {t("donateur")}
              </th>
              <th scope="col" className="py-2 text-right font-semibold">
                {t("montant")}
              </th>
              {tresorier && (
                <th scope="col" className="sr-only">
                  {t("actions")}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(lignes ?? []).map((l) => (
              <tr key={l.id}>
                <td className="py-2">{jour(l.donated_on)}</td>
                <td className="py-2">{l.category_name}</td>
                <td className="py-2">{l.method_name}</td>
                <td className="py-2">
                  {l.is_named ? l.donor_name : (l.service_title ?? t("quete"))}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {montant(l.amount_cents, l.currency)}
                </td>
                {tresorier && (
                  <td className="py-1 text-right">
                    <FormulaireAdmin
                      action={retirerDon}
                      bouton={t("retirer")}
                      boutonNom={t("retirerNom", {
                        montant: montant(l.amount_cents, l.currency),
                        date: jour(l.donated_on),
                      })}
                      variant="outline"
                      enLigne
                      messages={messages}
                    >
                      <input type="hidden" name="id" value={l.id} />
                    </FormulaireAdmin>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!tresorier && <p className="pt-2 text-meta text-muted-foreground">{t("sansNoms")}</p>}
      </div>
    </section>
  );
}
