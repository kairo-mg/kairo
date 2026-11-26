import { getTranslations } from "next-intl/server";
import type { egliseDuFideleEcran } from "../../../lib/fidele";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { demanderDepartement, quitterDepartement } from "../../departements/actions";

// Lot P3 (suite) · Le contenu de « Mon église », rendu sous <Suspense> par page.tsx APRÈS les vérifications
// (communauté, fiche) : ce composant ne redirige jamais (tests/suspense-sans-redirection.test.ts). La lecture
// (fidele_eglise) est lancée par la page EN MÊME TEMPS que la fiche ; elle arrive ici comme une promesse.
export async function ContenuEglise({
  ecranPromis,
}: {
  ecranPromis: ReturnType<typeof egliseDuFideleEcran> | Promise<null>;
}) {
  const [ecran, td] = await Promise.all([
    ecranPromis,
    getTranslations("fidele.accueil.departements"),
  ]);
  // Sans appartenance (ou réponse illisible) : aucune église, donc aucun département affiché
  const departements = ecran?.departments ?? [];
  const statut = new Map(
    departements.flatMap((d) => (d.status === null ? [] : [[d.id, d.status] as const])),
  );
  const messages = {
    succes: td("succes"),
    formulaire: td("technique"),
    refus: td("refus"),
    deja: td("deja"),
    lie: td("technique"),
    technique: td("technique"),
    enCours: td("enCours"),
  };

  return (
    <section aria-labelledby="accueil-departements" className="flex flex-col gap-3">
      <h2 id="accueil-departements" className="text-title font-bold text-foreground">
        {td("titre")}
      </h2>
      <p className="text-item leading-normal text-muted-foreground">{td("texte")}</p>
      {departements.length === 0 ? (
        <p className="text-small text-muted-foreground">{td("aucun")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {departements.map((d) => {
            const etat = statut.get(d.id);
            return (
              <li
                key={d.id}
                className="flex flex-col gap-2 rounded-card border border-border bg-card p-4"
              >
                <span className="text-item font-semibold text-foreground">{d.name}</span>
                {etat !== undefined && (
                  <span className="text-small text-muted-foreground">
                    {etat === "active" ? td("membre") : td("enAttente")}
                  </span>
                )}
                <FormulaireAdmin
                  action={etat === undefined ? demanderDepartement : quitterDepartement}
                  bouton={
                    etat === undefined
                      ? td("demander")
                      : etat === "active"
                        ? td("quitter")
                        : td("retirer")
                  }
                  boutonNom={
                    etat === undefined
                      ? td("demanderNom", { departement: d.name })
                      : etat === "active"
                        ? td("quitterNom", { departement: d.name })
                        : td("retirerNom", { departement: d.name })
                  }
                  variant={etat === undefined ? "default" : "outline"}
                  messages={messages}
                >
                  <input type="hidden" name="departmentId" value={d.id} />
                </FormulaireAdmin>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
