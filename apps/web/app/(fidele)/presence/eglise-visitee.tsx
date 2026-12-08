import type { EgliseVisitee } from "@kairo/core";
import { getFormatter, getTranslations } from "next-intl/server";

// Lot E5 · Après un passage comme visiteur dans une autre église de la communauté : un mot d'accueil, sa ville et ses
// trois prochains programmes ouverts à toute l'église (visited_church). Rien de plus : ni membres, ni groupes.
export async function AccueilEgliseVisitee({ eglise }: { eglise: EgliseVisitee }) {
  const [t, format] = await Promise.all([
    getTranslations("fidele.presence.visite"),
    getFormatter(),
  ]);
  return (
    <section
      aria-labelledby="eglise-visitee"
      className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5"
    >
      <h2 id="eglise-visitee" className="text-title font-bold text-foreground">
        {t("titre", { church: eglise.name })}
      </h2>
      <p className="text-item text-muted-foreground">
        {eglise.city ? t("ville", { city: eglise.city }) : t("sansVille")}
      </p>
      <h3 className="text-item font-semibold text-foreground">{t("prochains")}</h3>
      {eglise.services.length === 0 ? (
        <p className="text-small text-muted-foreground">{t("aucun")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {eglise.services.map((s) => (
            <li key={`${s.starts_at}-${s.title}`} className="flex flex-col gap-0.5 py-2.5">
              <span className="text-item text-foreground">{s.title}</span>
              <span className="text-small text-muted-foreground">
                {format.dateTime(new Date(s.starts_at), {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: eglise.timezone,
                })}
              </span>
              {s.location && (
                <span className="text-small text-muted-foreground">
                  {t("lieu", { location: s.location })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
