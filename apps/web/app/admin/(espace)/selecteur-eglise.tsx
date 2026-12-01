import { Button } from "@kairo/ui/components/button";
import { getTranslations } from "next-intl/server";
import type { AdminChurch } from "../../../lib/auth";

// V02-13 · Le choix de l'église active, dans la barre du haut (planche v1.6 : sélecteur après le nom de la communauté).
// Un formulaire ordinaire vers /admin/eglise-active : il marche sans JavaScript, et choisir une option ne change rien
// tant que la personne n'a pas appuyé sur « Changer » (WCAG 3.2.2 : pas de changement de contexte à la saisie).
// Affiché seulement quand la personne administre au moins deux églises ; sinon, le nom de l'église suffit.
type Props = { eglises: AdminChurch[]; active: AdminChurch };

export async function SelecteurEglise({ eglises, active }: Props) {
  const t = await getTranslations("admin.gabarit");
  if (eglises.length < 2) return active.name;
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
            {eglise.name}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline">
        {t("changerEglise")}
      </Button>
    </form>
  );
}
