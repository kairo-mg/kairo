import { iconeDuDepartement } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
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
  const [ecran, td, te] = await Promise.all([
    ecranPromis,
    getTranslations("fidele.accueil.departements"),
    getTranslations("fidele.eglise"),
  ]);
  // Lot D2b · « Resp. : Paul K. · 28 membres » : seulement ce que la base rend (rien si la base ne le rend pas)
  const details = (leader: string | null | undefined, members: number | null | undefined) =>
    [
      leader ? te("responsable", { nom: leader }) : null,
      members !== null && members !== undefined ? te("membres", { count: members }) : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const tribu = ecran?.tribe ?? null;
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
    <>
      {/* Lot D2b · La carte « Ma tribu » (planche « Mon église ») ; socle de la planche : « Rejoindre le groupe
          WhatsApp » quand le responsable a enregistré le lien (la base ne le donne qu'aux membres de la tribu) */}
      {tribu !== null && (
        <section
          aria-labelledby="ma-tribu"
          className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-night text-brand-foreground"
            >
              <Icon name="users" className="size-6" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 id="ma-tribu" className="text-small text-muted-foreground">
                {te("maTribu")}
              </h2>
              <p className="text-title font-bold text-foreground">{tribu.name}</p>
              {details(tribu.leader, tribu.members) && (
                <p className="text-small text-muted-foreground">
                  {details(tribu.leader, tribu.members)}
                </p>
              )}
            </div>
          </div>
          {tribu.whatsapp && (
            <a
              href={tribu.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={te("whatsappNom", { tribu: tribu.name })}
              data-touche="contour"
              className="flex min-h-button items-center justify-center gap-2 rounded-button border border-input bg-card px-4 text-small font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Icon name="chat" aria-hidden="true" className="size-4.5" />
              {te("whatsapp")}
            </a>
          )}
        </section>
      )}
      <section aria-labelledby="accueil-departements" className="flex flex-col gap-3">
        {/* Lot V1 · Le titre et, à droite, « Choisissez où servir » (planche) */}
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="accueil-departements" className="text-title font-bold text-foreground">
            {td("titre")}
          </h2>
          {departements.length > 0 && (
            <span className="text-small text-muted-foreground">{td("choisir")}</span>
          )}
        </div>
        {departements.length === 0 ? (
          <p className="text-small text-muted-foreground">{td("aucun")}</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {departements.map((d) => {
              const etat = statut.get(d.id);
              return (
                <li
                  key={d.id}
                  className="flex flex-col gap-2 rounded-card border border-card-line bg-card px-4 py-3.5"
                >
                  {/* Lot D2 · La carte de la planche (« Mon église ») : l'icône, le nom, puis « Rejoindre » en contour à
                    droite, ou la pastille « Membre » / « En attente » */}
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-brand-dark"
                    >
                      <Icon name={iconeDuDepartement(d.name, d.icon)} className="size-5.5" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-item font-semibold text-foreground">{d.name}</span>
                      {/* Deux lignes : « 3 membres » ne se coupe jamais */}
                      {d.leader && (
                        <span className="text-small text-muted-foreground">
                          {te("responsableCourt", { nom: d.leader })}
                        </span>
                      )}
                      {d.members !== null && d.members !== undefined && (
                        <span className="text-small text-muted-foreground">
                          {te("membres", { count: d.members })}
                        </span>
                      )}
                    </span>
                    {etat === undefined ? (
                      <FormulaireAdmin
                        action={demanderDepartement}
                        bouton={td("rejoindre")}
                        boutonNom={td("demanderNom", { departement: d.name })}
                        variant="outline"
                        accent
                        enLigne
                        messages={messages}
                      >
                        <input type="hidden" name="departmentId" value={d.id} />
                      </FormulaireAdmin>
                    ) : (
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-meta font-semibold ${
                          etat === "active"
                            ? "bg-primary/10 text-brand-dark"
                            : "bg-brand-secondary-light text-brand-secondary-dark"
                        }`}
                      >
                        {etat === "active" && <Icon name="check" className="size-3.5" />}
                        {etat === "active" ? td("membre") : td("enAttente")}
                      </span>
                    )}
                  </div>
                  {etat !== undefined && (
                    <div className="flex justify-end">
                      <FormulaireAdmin
                        action={quitterDepartement}
                        bouton={etat === "active" ? td("quitter") : td("retirer")}
                        boutonNom={
                          etat === "active"
                            ? td("quitterNom", { departement: d.name })
                            : td("retirerNom", { departement: d.name })
                        }
                        variant="outline"
                        enLigne
                        messages={messages}
                      >
                        <input type="hidden" name="departmentId" value={d.id} />
                      </FormulaireAdmin>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
