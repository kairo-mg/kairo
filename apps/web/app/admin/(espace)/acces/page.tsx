import {
  MODULE_KEYS,
  PERMISSION_MATRIX,
  PERMISSION_ROLES,
  type ModuleKey,
  type PermissionCell,
} from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getChurchModules } from "../../../../lib/modules";
import { FormulaireAdmin } from "../formulaire-admin";
import { basculerModule } from "./actions";

// V03-13 · Accès et modules (planche v1.6, écran « acces ») : les modules de l'église (le super admin les active ou les
// désactive ; un module désactivé disparaît pour tous, ses données restent), et le tableau des permissions par rôle,
// EN LECTURE (il décrit ce que la base applique ; il ne se règle pas).
// Écart avec la planche : les cases du tableau ne se cochent pas (les droits sont dans la base, décision 21), et les
// modules de 2027 (stock, boutique, commentaires) n'y figurent pas encore.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.acces");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CARTE = "flex flex-col gap-3 rounded-card border border-card-line bg-card p-5";
// La clé de traduction d'un module (camelCase dans fr.json)
const CLE_MODULE = {
  presences: "presences",
  pastoral_care: "pastoralCare",
  donations: "donations",
  live: "live",
  announcements: "announcements",
  agenda: "agenda",
  birthdays: "birthdays",
  streak: "streak",
} as const satisfies Record<ModuleKey, string>;
const CLE_ROLE = {
  pastor: "pastor",
  treasurer: "treasurer",
  tribe_leader: "tribeLeader",
  dept_leader: "deptLeader",
  welcome: "welcome",
  media: "media",
  member: "member",
} as const;

export default async function AccesPage() {
  const autorite = await getActiveChurchAuthority();
  if (autorite === null) redirect("/admin/connexion");
  const [t, tf] = await Promise.all([
    getTranslations("admin.acces"),
    getTranslations("admin.formulaires"),
  ]);
  if (!autorite.isSuperAdmin && !autorite.isPrincipalPastor) {
    return (
      <>
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <section className={CARTE}>
          <p className="text-item text-muted-foreground">{t("reserve")}</p>
        </section>
      </>
    );
  }
  const modules = await getChurchModules(autorite.eglise.id);
  const messages = {
    succes: t("succes"),
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };

  const libelleCase = (cell: PermissionCell) => {
    const precision =
      "precision" in cell && cell.precision ? t(`precisions.${cell.precision}`) : null;
    if (cell.acces === "soi") return precision ?? "";
    const base = t(`acces.${cell.acces}`);
    return precision ? `${base} · ${precision}` : base;
  };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <p className="text-copy text-muted-foreground">{t("texte")}</p>
      </div>

      <section aria-labelledby="acces-modules" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="acces-modules" className="text-title font-semibold text-foreground">
            {t("titreModules")}
          </h2>
          <p className="text-small text-muted-foreground">{t("texteModules")}</p>
        </div>
        {!autorite.isSuperAdmin && (
          <p className="text-small text-muted-foreground">{t("seulSuperAdmin")}</p>
        )}
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {MODULE_KEYS.map((cle) => {
            const actif = modules.get(cle) === true;
            const nom = t(`modules.${CLE_MODULE[cle]}.nom`);
            return (
              <li key={cle} className={CARTE}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-item font-bold text-foreground">{nom}</h3>
                  <span
                    className={
                      actif
                        ? "rounded-chip bg-primary px-2 py-0.5 text-meta font-semibold text-primary-foreground"
                        : "rounded-chip bg-surface-muted/40 px-2 py-0.5 text-meta font-semibold text-foreground"
                    }
                  >
                    {actif ? t("actif") : t("inactif")}
                  </span>
                </div>
                <p className="text-small leading-normal text-muted-foreground">
                  {t(`modules.${CLE_MODULE[cle]}.description`)}
                </p>
                {autorite.isSuperAdmin && (
                  <FormulaireAdmin
                    action={basculerModule}
                    bouton={actif ? t("desactiver") : t("activer")}
                    boutonNom={t("basculer", {
                      module: nom,
                      action: actif ? t("desactiver") : t("activer"),
                    })}
                    variant="outline"
                    reinitialiser={false}
                    messages={messages}
                  >
                    <input type="hidden" name="key" value={cle} />
                    <input type="hidden" name="enabled" value={actif ? "non" : "oui"} />
                  </FormulaireAdmin>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="acces-permissions" className={CARTE}>
        <h2 id="acces-permissions" className="text-title font-semibold text-foreground">
          {t("titrePermissions")}
        </h2>
        <p className="text-small leading-normal text-muted-foreground">{t("textePermissions")}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-3xl border-collapse text-left text-small">
            <thead>
              <tr className="border-b border-border">
                <th
                  scope="col"
                  className="py-2.25 pr-3 text-meta font-medium whitespace-nowrap text-muted-foreground"
                >
                  {t("colonnePermission")}
                </th>
                {PERMISSION_ROLES.map((role) => (
                  <th
                    key={role}
                    scope="col"
                    className="px-2 py-2.25 text-meta font-medium whitespace-nowrap text-muted-foreground"
                  >
                    {t(`roles.${CLE_ROLE[role]}`)}
                  </th>
                ))}
              </tr>
            </thead>
            {PERMISSION_MATRIX.map((groupe) => (
              <tbody key={groupe.groupe}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={PERMISSION_ROLES.length + 1}
                    className="pt-4 pb-1 text-meta font-bold tracking-wide text-brand-dark uppercase"
                  >
                    {t(`groupes.${groupe.groupe}`)}
                  </th>
                </tr>
                {groupe.lignes.map((ligne) => (
                  <tr key={ligne.cle} className="border-b border-border">
                    <th scope="row" className="py-2 pr-3 font-normal text-foreground">
                      {t(`permissions.${ligne.cle}`)}
                    </th>
                    {ligne.cases.map((cell, i) => (
                      <td key={PERMISSION_ROLES[i]} className="px-2 py-2 text-foreground">
                        <span className="inline-flex items-center gap-1">
                          {cell.acces === "verrou" && <Icon name="lock" className="size-4" />}
                          {cell.acces === "oui" && (
                            <Icon name="check" className="size-4 text-brand" />
                          )}
                          {libelleCase(cell)}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>
    </>
  );
}
