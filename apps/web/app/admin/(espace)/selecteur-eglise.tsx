import { Button } from "@kairo/ui/components/button";
import { cn } from "@kairo/ui/lib/utils";
import { getTranslations } from "next-intl/server";
import type { AdminChurch } from "../../../lib/auth";

// V02-13 · Le choix de l'église active, dans la barre du haut (planche v1.6 : sélecteur après le nom de la communauté).
// Un formulaire ordinaire vers /admin/eglise-active : il marche sans JavaScript, et choisir une option ne change rien
// tant que la personne n'a pas appuyé sur « Changer » (WCAG 3.2.2 : pas de changement de contexte à la saisie).
// Affiché seulement quand la personne administre au moins deux églises ; sinon, le nom de l'église suffit.
// V07-12 · L'église de formation s'appelle « Mode formation (données fictives) » ; une étiquette dit l'espace actif
// (« ÉGLISE RÉELLE » ou « FORMATION », planche) pour qui a accès au mode formation.
type Props = { eglises: AdminChurch[]; active: AdminChurch };

export async function SelecteurEglise({ eglises, active }: Props) {
  const [t, tf] = await Promise.all([
    getTranslations("admin.gabarit"),
    getTranslations("admin.formation"),
  ]);
  const avecFormation = eglises.some((e) => e.isTraining);
  const etiquette = avecFormation && (
    <span
      className={cn(
        "shrink-0 rounded-full border px-2 text-meta font-semibold tracking-wide whitespace-nowrap",
        active.isTraining
          ? "border-yellow-200 bg-yellow-50 text-yellow-900"
          : "border-border text-muted-foreground",
      )}
    >
      {active.isTraining ? tf("etiquetteFormation") : tf("etiquetteReelle")}
    </span>
  );
  const nom = (eglise: AdminChurch) => (eglise.isTraining ? tf("option") : eglise.name);
  if (eglises.length < 2)
    return (
      <span className="flex items-center gap-2">
        {nom(active)}
        {etiquette}
      </span>
    );
  return (
    <form action="/admin/eglise-active" method="post" className="flex items-center gap-2">
      <label htmlFor="eglise-active" className="sr-only">
        {t("egliseActive")}
      </label>
      <select
        id="eglise-active"
        data-visite="admin-eglise"
        name="eglise"
        defaultValue={active.id}
        className="h-11 max-w-64 min-w-0 truncate rounded-field border border-input bg-background px-2 text-small font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {eglises.map((eglise) => (
          <option key={eglise.id} value={eglise.id}>
            {nom(eglise)}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline">
        {t("changerEglise")}
      </Button>
      {etiquette}
    </form>
  );
}
