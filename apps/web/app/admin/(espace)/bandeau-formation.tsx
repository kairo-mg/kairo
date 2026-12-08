import { Button } from "@kairo/ui/components/button";
import { Icon } from "@kairo/ui/components/icon";
import { getTranslations } from "next-intl/server";

// V07-12 · Le bandeau permanent du mode formation (planche v1.6, FORMATION_BANNER) : en haut de chaque page de
// l'administration tant que l'église active est une église de formation. « Quitter le mode formation » ramène à la
// première église réelle, par le même formulaire que le sélecteur (/admin/eglise-active : sans JavaScript).
// Couleurs de l'échelle de Tailwind (règle 10) : le doré clair et le doré foncé de la planche, contraste > 4,5 : 1.
export async function BandeauFormation({ egliseReelle }: { egliseReelle: string | null }) {
  const t = await getTranslations("admin.formation");
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-yellow-900"
    >
      <span className="flex items-center gap-2 text-item font-semibold">
        <Icon name="sliders" className="size-4.5 shrink-0" />
        {t("bandeau")}
      </span>
      {egliseReelle !== null && (
        <form action="/admin/eglise-active" method="post">
          <input type="hidden" name="eglise" value={egliseReelle} />
          <Button type="submit" variant="outline">
            {t("quitter")}
          </Button>
        </form>
      )}
    </div>
  );
}
