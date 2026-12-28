import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getCurrentCommunity } from "../../../../lib/community";
import { FormulaireImport } from "./formulaire-import";

// V08-13 · « Importer des membres » (cahier 9), pour le super admin : la SIMULATION de l'import du fichier Excel de
// l'église. Rien n'est écrit (l'import réel, avec l'accord des personnes, arrive en 1.0.0, V10-03). Le serveur
// revérifie le rôle à l'envoi.
export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.import"),
  ]);
  return {
    title: `${t("title")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

const RAISONS = [
  "prenom",
  "nom",
  "courriel",
  "telephone",
  "naissance",
  "sexe",
  "statut",
  "tribu",
  "arrivee",
  "contact",
  "tribuInconnue",
  "dejaInscrit",
] as const;
const STATUTS = ["visitor", "newcomer", "assembly", "member", "child"] as const;

export default async function ImportPage() {
  const acces = await verifierAccesAdmin();
  if (!acces.ok || !acces.eglise.isSuperAdmin) notFound();
  const t = await getTranslations("admin.import");
  // Les textes à trous ({total}, {colonnes}…) sont remplis dans le navigateur : on les passe BRUTS (t.raw). Un t() sans
  // valeurs écrivait une erreur FORMATTING_ERROR dans les journaux à chaque affichage de la page.
  const textes = {
    fichier: t("fichier"),
    aide: t("aide"),
    bouton: t("bouton"),
    enCours: t("enCours"),
    erreurs: {
      refus: t("erreurs.refus"),
      fichier: t("erreurs.fichier"),
      illisible: t("erreurs.illisible"),
      technique: t("erreurs.technique"),
    },
    resume: t.raw("resume") as string,
    pretes: t("pretes"),
    rejetees: t("rejetees"),
    statuts: Object.fromEntries(STATUTS.map((s) => [s, t(`statuts.${s}`)])) as Record<
      (typeof STATUTS)[number],
      string
    >,
    colonnesIgnorees: t.raw("colonnesIgnorees") as string,
    colonnesManquantes: t("colonnesManquantes"),
    ligne: t("ligne"),
    raison: t("raison"),
    statutCompte: t.raw("statutCompte") as string,
    raisons: Object.fromEntries(RAISONS.map((r) => [r, t(`raisons.${r}`)])),
    doublonDe: t.raw("doublonDe") as string,
    rienEcrit: t("rienEcrit"),
    plusDe: t("plusDe"),
  };
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("title")}</h1>
          <p className="text-copy text-muted-foreground">{t("intro")}</p>
        </div>
        <p className="text-small text-muted-foreground">{t("colonnes")}</p>
      </div>
      <section className="flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5">
        <FormulaireImport textes={textes} />
      </section>
    </div>
  );
}
