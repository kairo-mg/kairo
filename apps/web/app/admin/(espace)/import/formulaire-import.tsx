"use client";

import { Button } from "@kairo/ui/components/button";
import { useLocale } from "next-intl";
import { useActionState } from "react";
import { simulerImportMembres, type EtatImport } from "./actions";

// V08-13 · Le dépôt du fichier et le rapport de simulation. Les textes arrivent traduits (la page est un composant
// serveur) ; les raisons de rejet sont des codes traduits par la table « raisons ».
type Textes = {
  fichier: string;
  aide: string;
  bouton: string;
  enCours: string;
  erreurs: Record<"refus" | "fichier" | "illisible" | "technique", string>;
  resume: string;
  pretes: string;
  rejetees: string;
  statuts: Record<"visitor" | "newcomer" | "assembly" | "member" | "child", string>;
  colonnesIgnorees: string;
  colonnesManquantes: string;
  ligne: string;
  raison: string;
  statutCompte: string;
  raisons: Record<string, string>;
  doublonDe: string;
  rienEcrit: string;
  plusDe: string;
};

export function FormulaireImport({ textes }: { textes: Textes }) {
  // Les raisons d'une ligne, en liste dans la langue de l'interface (« a, b et c » en français)
  const liste = new Intl.ListFormat(useLocale(), { style: "long", type: "conjunction" });
  const [etat, envoyer, enCours] = useActionState(simulerImportMembres, {
    etat: "pret",
  } as EtatImport);
  const raison = (code: string) =>
    code.startsWith("doublon:")
      ? textes.doublonDe.replace("{ligne}", code.slice("doublon:".length))
      : (textes.raisons[code] ?? code);

  return (
    <div className="flex flex-col gap-5">
      <form action={envoyer} className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-end gap-3">
          {/* min-w-0 et w-full : au téléphone, le champ fichier natif ne dépasse plus de sa carte (23 déc. 2026) */}
          <label className="flex w-full min-w-0 flex-col gap-1 text-small font-semibold text-foreground sm:w-auto">
            {textes.fichier}
            <input
              type="file"
              name="fichier"
              required
              aria-describedby="import-aide"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="min-h-button w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-copy font-normal"
            />
          </label>
          <Button type="submit" disabled={enCours}>
            {enCours ? textes.enCours : textes.bouton}
          </Button>
        </div>
        {/* Sous la rangée : le champ et le bouton restent alignés */}
        <p id="import-aide" className="text-meta text-muted-foreground">
          {textes.aide}
        </p>
      </form>

      <div role="status" aria-live="polite" className="flex flex-col gap-4">
        {etat.etat === "erreur" && (
          <p className="text-copy font-semibold text-destructive">{textes.erreurs[etat.erreur]}</p>
        )}
        {etat.etat === "fait" && (
          <>
            <p className="text-item font-semibold text-foreground">
              {textes.resume
                .replace("{total}", String(etat.rapport.total))
                .replace("{pretes}", String(etat.rapport.valides))
                .replace("{rejetees}", String(etat.rapport.rejeteesTotal))}
            </p>
            <p className="text-small text-muted-foreground">{textes.rienEcrit}</p>
            <ul className="flex flex-wrap gap-2">
              {(Object.keys(etat.rapport.parStatut) as (keyof typeof textes.statuts)[]).map((s) => (
                <li key={s} className="rounded-full bg-muted px-3 py-1 text-small text-foreground">
                  {textes.statutCompte
                    .replace("{statut}", textes.statuts[s])
                    .replace("{n}", String(etat.rapport.parStatut[s]))}
                </li>
              ))}
            </ul>
            {etat.rapport.colonnesManquantes.length > 0 && (
              <p className="text-copy font-semibold text-destructive">
                {textes.colonnesManquantes}
              </p>
            )}
            {etat.rapport.colonnesIgnorees.length > 0 && (
              <p className="text-small text-muted-foreground">
                {textes.colonnesIgnorees.replace(
                  "{colonnes}",
                  etat.rapport.colonnesIgnorees.join(", "),
                )}
              </p>
            )}
            {etat.rapport.rejetees.length > 0 && (
              <table className="w-full text-left text-copy">
                <caption className="pb-2 text-left text-small font-semibold text-foreground">
                  {textes.rejetees}
                </caption>
                <thead className="text-small text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-1 font-semibold">
                      {textes.ligne}
                    </th>
                    <th scope="col" className="py-1 font-semibold">
                      {textes.raison}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {etat.rapport.rejetees.map((r) => (
                    <tr key={r.ligne}>
                      <th scope="row" className="py-1 font-semibold tabular-nums">
                        {r.ligne}
                      </th>
                      <td className="py-1">{liste.format(r.raisons.map(raison))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {etat.rapport.rejeteesTotal > etat.rapport.rejetees.length && (
              <p className="text-small text-muted-foreground">{textes.plusDe}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
