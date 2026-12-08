import { Icon } from "@kairo/ui/components/icon";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { getServerSupabase } from "../../../lib/supabase/server";
import { BoutonEnregistrer } from "../enregistrer";

// V06-25 · « Enregistrés » (planche « fiche », onglet Enregistrés) : les versets, messages et programmes que la personne
// a gardés, du plus récent au plus ancien. Un message retiré ou un programme qui ne la concerne plus n'apparaît plus.
const ICONE = { verse: "bookmark", message: "megaphone", service: "calendar" } as const;

// fuseau : celui de l'église (la carte de membre, déjà lue par la page « Moi »)
export async function OngletEnregistres({ eglise, fuseau }: { eglise: string; fuseau: string }) {
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.moi.enregistres"),
    getFormatter(),
    getServerSupabase(),
  ]);
  if (supabase === null) return null;
  const { data } = await supabase.rpc("my_saved_items", { p_church: eglise });
  const elements = data ?? [];
  const libelles = { enregistrer: t("enregistrer"), enregistre: t("retirer"), erreur: t("erreur") };

  return (
    <section aria-label={t("titre")} className="flex flex-col gap-3">
      {elements.length === 0 && <p className="text-copy text-muted-foreground">{t("vide")}</p>}
      {elements.map((e) => {
        const kind = e.kind as keyof typeof ICONE;
        const lien =
          kind === "message" ? `/messages/${e.message_id}` : kind === "service" ? "/agenda" : null;
        const quand = e.at
          ? format.dateTime(new Date(e.at), {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: fuseau,
            })
          : null;
        return (
          <article
            key={e.id}
            className="flex items-start gap-3 rounded-card border border-card-line bg-card p-4"
          >
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"
            >
              <Icon name={ICONE[kind]} className="size-5" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-meta font-semibold text-muted-foreground uppercase">
                {t(`type.${kind}`)}
              </span>
              {lien !== null ? (
                <Link
                  prefetch={false}
                  href={lien}
                  className="text-item font-semibold text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {e.title}
                </Link>
              ) : (
                <p className="font-heading text-item text-foreground">{e.title}</p>
              )}
              <p className="text-small text-muted-foreground">
                {[e.detail, quand].filter(Boolean).join(" · ")}
              </p>
              <BoutonEnregistrer
                churchId={eglise}
                cible={{ kind: "verse", verseDay: e.verse_day ?? 1 }}
                enregistreId={e.id}
                libelles={libelles}
              />
            </div>
          </article>
        );
      })}
      <p className="text-meta text-muted-foreground">{t("aide")}</p>
    </section>
  );
}
