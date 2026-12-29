import { getTranslations } from "next-intl/server";
import Link from "next/link";

// Lot 31 · V07-10 · « À faire cette semaine » (planche « tableau », todoCard) : des comptes, chacun mène à l'écran qui
// agit. Rien de nominatif ici : les noms sont sur l'écran du suivi, des fidèles ou des invitations, avec leurs droits.
// Une ligne à 0 est cochée (« Tout est fait » quand il ne reste rien) ; une ligne null (module inactif, ou pas super
// admin pour les invitations) n'est pas montrée.
type Todo = {
  to_call: number | null;
  to_welcome: number | null;
  expired_invitations: number | null;
  total: number;
};

export async function AFaire({ todo }: { todo: Todo }) {
  const t = await getTranslations("admin.tableau.aFaire");
  const lignes = [
    { cle: "appeler", n: todo.to_call, href: "/admin/suivi" },
    { cle: "accueillir", n: todo.to_welcome, href: "/admin/fideles" },
    { cle: "invitations", n: todo.expired_invitations, href: "/admin/invitations" },
  ] as const;
  const visibles = lignes.filter((l) => l.n !== null);
  const restantes = visibles.filter((l) => (l.n ?? 0) > 0).length;
  return (
    <section
      aria-labelledby="tableau-a-faire"
      className="flex min-w-0 flex-col gap-3 rounded-card border border-border border-l-4 border-l-primary bg-card p-5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="tableau-a-faire" className="text-title font-semibold text-foreground">
          {t("titre")}
        </h2>
        <span className="text-small text-muted-foreground">
          {restantes === 0
            ? t("toutFait")
            : t("restantes", { n: restantes, total: visibles.length })}
        </span>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {visibles.map((l) => {
          const fait = (l.n ?? 0) === 0;
          return (
            <li key={l.cle} className="flex flex-wrap items-center gap-3 py-2.5">
              <span
                aria-hidden="true"
                className={`size-4 shrink-0 rounded-full border-2 ${fait ? "border-primary bg-primary" : "border-muted-foreground"}`}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span
                  className={`text-copy font-semibold ${fait ? "text-muted-foreground line-through" : "text-foreground"}`}
                >
                  {t(`${l.cle}.titre`, { count: l.n ?? 0 })}
                </span>
                {/* Rien à faire : l'explication (« Des responsables n'ont pas activé… ») contredirait le titre */}
                {!fait && (
                  <span className="text-small text-muted-foreground">{t(`${l.cle}.texte`)}</span>
                )}
              </span>
              {!fait && (
                <Link
                  prefetch={false}
                  href={l.href}
                  data-touche="contour"
                  className="inline-flex min-h-button items-center rounded-button border border-border bg-card px-4 text-small font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {t(`${l.cle}.bouton`)}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
