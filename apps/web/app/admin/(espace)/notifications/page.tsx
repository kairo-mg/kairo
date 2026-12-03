import { ADMIN_NOTIFICATION_KINDS, adresseNotificationAdmin } from "@kairo/core";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { notificationsAdmin } from "../../../../lib/admin/notifications";
import { getCurrentCommunity } from "../../../../lib/community";
import { ToutLu } from "./tout-lu";

// Lot G1 · « Tout voir » de la cloche : les notifications de la personne dans l'église ACTIVE, filtrables par sorte
// (?type=). La base décide de ce que chacun voit (admin_notifications) ; un clic mène à l'écran où l'élément se décide.
const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";
// La clé de traduction de chaque rôle proposé (camelCase, convention des messages)
const ROLES = { pastor: "pastor", treasurer: "treasurer", tribe_leader: "tribeLeader" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.cloche"),
  ]);
  return {
    title: `${t("titre")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const [acces, params] = await Promise.all([verifierAccesAdmin(), searchParams]);
  if (!acces.ok) redirect("/admin/connexion");
  const [t, format, notifications] = await Promise.all([
    getTranslations("admin.cloche"),
    getFormatter(),
    notificationsAdmin(acces.eglise.id),
  ]);
  const type = ADMIN_NOTIFICATION_KINDS.find((k) => k === params.type) ?? null;
  const items = (notifications?.items ?? []).filter((i) => type === null || i.kind === type);
  const texte = (item: (typeof items)[number]) => {
    switch (item.kind) {
      case "absence":
        return t("absence", { nom: item.person_name, semaines: Number(item.detail ?? 0) });
      case "department":
        return t("department", { nom: item.person_name, groupe: item.detail ?? "" });
      case "invitation":
        return t("invitation", { nom: item.person_name });
      case "role":
        return t("role", {
          nom: item.person_name,
          role: t(`roles.${ROLES[item.detail as keyof typeof ROLES] ?? "autre"}`),
        });
    }
  };
  const filtres = [null, ...ADMIN_NOTIFICATION_KINDS] as const;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-display font-semibold text-foreground">{t("titre")}</h1>
        {(notifications?.unread ?? 0) > 0 && <ToutLu />}
      </div>
      <nav aria-label={t("filtres")} className="flex flex-wrap gap-2">
        {filtres.map((f) => (
          <Link
            key={f ?? "tous"}
            prefetch={false}
            href={f === null ? "/admin/notifications" : `/admin/notifications?type=${f}`}
            aria-current={type === f ? "page" : undefined}
            className={
              type === f
                ? "inline-flex min-h-button items-center rounded-full bg-primary px-4 text-small font-semibold text-primary-foreground"
                : "inline-flex min-h-button items-center rounded-full border border-border bg-background px-4 text-small font-semibold text-foreground hover:bg-muted"
            }
          >
            {t(`filtre.${f ?? "tous"}`)}
          </Link>
        ))}
      </nav>
      <section aria-labelledby="notifications-liste" className={CARTE}>
        <h2 id="notifications-liste" className="sr-only">
          {t("titre")}
        </h2>
        {items.length === 0 ? (
          <p className="text-small text-muted-foreground">{t("vide")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {items.map((item) => (
              <li key={`${item.kind}-${item.id}`} className="flex flex-col gap-0.5 py-3">
                <Link
                  prefetch={false}
                  href={adresseNotificationAdmin(item.kind)}
                  className="text-item font-semibold text-foreground hover:underline"
                >
                  {texte(item)}
                </Link>
                <span className="text-meta text-muted-foreground">
                  {format.dateTime(new Date(item.created_at), {
                    dateStyle: "long",
                    timeStyle: "short",
                    timeZone: acces.eglise.timezone,
                  })}
                  {item.read ? "" : ` · ${t("nonLue")}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
