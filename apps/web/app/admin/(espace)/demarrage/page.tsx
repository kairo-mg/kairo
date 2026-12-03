import { etapesDemarrage, type EtapeDemarrage } from "@kairo/core";
import { buttonVariants } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { cn } from "@kairo/ui/lib/utils";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { demarrageDeLEglise } from "../../../../lib/admin/demarrage";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";

// V07-11 · « Démarrage de l'église » (planche v1.6, écran « demarrage ») : la liste à suivre pour chaque nouvelle église,
// du logo au premier culte pointé. Rien à cocher : chaque étape se coche toute seule à partir des données
// (church_onboarding, des nombres seulement), et mène à l'écran où elle se règle.
// Réservé au super admin de l'église active (la base le revérifie). Écart voulu avec la planche : « QR de l'entrée
// essayé » au lieu de « Affiche QR imprimée » (le QR de l'entrée change toutes les 30 s : il ne s'imprime pas).
export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.demarrage"),
  ]);
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

const CARTE = "flex flex-col gap-4 rounded-card border border-card-line bg-card p-6";

export default async function DemarragePage() {
  const autorite = await getActiveChurchAuthority();
  if (autorite === null) redirect("/admin/connexion");
  const { eglise } = autorite;
  const t = await getTranslations("admin.demarrage");
  const entete = (
    <div className="flex flex-col gap-1">
      <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
      <p className="text-item text-muted-foreground">{t("intro")}</p>
    </div>
  );
  if (!autorite.isSuperAdmin) {
    return (
      <>
        {entete}
        <section className={CARTE}>
          <p className="text-item text-muted-foreground">{t("reserve")}</p>
        </section>
      </>
    );
  }

  const etat = await demarrageDeLEglise(eglise.id);
  if (etat === null) {
    return (
      <>
        {entete}
        <section className={CARTE}>
          <p role="alert" className="text-item text-muted-foreground">
            {t("erreur")}
          </p>
        </section>
      </>
    );
  }
  const etapes = etapesDemarrage(etat);
  const faites = etapes.filter((e) => e.fait).length;

  const detail = (e: EtapeDemarrage): string => {
    switch (e.cle) {
      case "identite":
        return t("etapes.identite.detail", { fait: e.fait ? "oui" : "non" });
      case "formation":
        return t("etapes.formation.detail", {
          ouverte: e.valeurs.ouverte === 1 ? "oui" : "non",
          equipe: e.valeurs.equipe ?? 0,
        });
      case "groupes":
        return t("etapes.groupes.detail", {
          tribus: e.valeurs.tribus ?? 0,
          departements: e.valeurs.departements ?? 0,
        });
      case "responsables":
        return t("etapes.responsables.detail", {
          actives: e.valeurs.actives ?? 0,
          total: e.valeurs.total ?? 0,
        });
      default:
        return t(`etapes.${e.cle}.detail`, { n: e.valeurs.n ?? 0 });
    }
  };

  return (
    <>
      {entete}
      <section aria-labelledby="demarrage-eglise" className={CARTE}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="demarrage-eglise" className="text-title font-semibold text-foreground">
            {eglise.name}
          </h2>
          <span className="text-small text-muted-foreground">
            {t("progression", { fait: faites, total: etapes.length })}
          </span>
        </div>
        {/* La barre : un segment par étape (aucune largeur calculée en dur, règle 10) */}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={etapes.length}
          aria-valuenow={faites}
          aria-valuetext={t("progression", { fait: faites, total: etapes.length })}
          aria-label={t("barre")}
          className="flex gap-1"
        >
          {etapes.map((e, i) => (
            <span
              key={e.cle}
              aria-hidden="true"
              className={cn("h-2 flex-1 rounded-full", i < faites ? "bg-primary" : "bg-muted")}
            />
          ))}
        </div>
        <ul className="flex flex-col">
          {etapes.map((e) => {
            const titre = t(`etapes.${e.cle}.titre`);
            return (
              <li
                key={e.cle}
                className="flex flex-wrap items-center gap-3 border-b border-border py-3 last:border-b-0"
              >
                {e.fait ? (
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-white">
                    <Icon name="check" className="size-4" />
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="size-7 shrink-0 rounded-full border-2 border-border"
                  />
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span aria-hidden="true" className="text-item font-semibold text-foreground">
                    {titre}
                  </span>
                  <span className="sr-only">
                    {t("titreEtat", { titre, etat: e.fait ? t("fait") : t("aFaire") })}
                  </span>
                  <span className="text-small text-muted-foreground">{detail(e)}</span>
                </span>
                {!e.fait && e.action !== null && (
                  <Link
                    prefetch={false}
                    href={e.action.href}
                    aria-label={t("actionPour", {
                      action: t(`actions.${e.action.cle}`),
                      etape: titre,
                    })}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    {t(`actions.${e.action.cle}`)}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        {faites === etapes.length && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-card bg-success/10 p-4 text-item font-semibold text-foreground"
          >
            <Icon name="check" className="size-5 text-success" />
            {t("pret")}
          </p>
        )}
      </section>
    </>
  );
}
