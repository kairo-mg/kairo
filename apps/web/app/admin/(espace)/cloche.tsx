"use client";

import { adresseNotificationAdmin, type AdminNotifications } from "@kairo/core";
import { Icon, type IconName } from "@kairo/ui/components/icon";
import { cn } from "@kairo/ui/lib/utils";
import { useFormatter, useNow, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { marquerNotificationLue, toutMarquerLu } from "./notifications/actions";

// Lot G1 · La cloche de la barre du haut (planche « ka-bell ») : un clic ouvre un panneau, sans quitter la page.
//   - « Activité » : ce qui attend la personne (admin_notifications : la base décide de ce que chacun voit) ; un clic
//     marque l'élément comme lu et mène à l'écran où il se décide ;
//   - « À faire » : les comptes de la semaine (V07-10), pour qui les a (pasteur, super admin, module Présences).
// Le point signale du non lu, ou une action à faire. Échap ou un clic ailleurs ferme le panneau ; le focus revient à
// la cloche. Aucun contenu sensible : un nom, un groupe ou un rôle seulement.
const sansAbonnement = () => () => undefined;
const ROND =
  "relative flex size-button items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

type LigneAFaire = { cle: "appeler" | "accueillir" | "invitations"; n: number; href: string };
type Item = AdminNotifications["items"][number];

// La clé de traduction de chaque rôle proposé (camelCase, convention des messages)
const ROLES = { pastor: "pastor", treasurer: "treasurer", tribe_leader: "tribeLeader" } as const;

const ICONE: Record<Item["kind"], IconName> = {
  absence: "heart",
  department: "users",
  invitation: "mail",
  role: "key",
};

export function Cloche({
  notifications,
  aFaire,
}: {
  notifications: AdminNotifications | null;
  aFaire: LigneAFaire[] | null;
}) {
  const t = useTranslations("admin.cloche");
  const ta = useTranslations("admin.tableau.aFaire");
  const format = useFormatter();
  // L'heure de référence de « il y a 2 h » (next-intl : la même au serveur et au navigateur)
  const maintenant = useNow();
  const router = useRouter();
  const panneauId = useId();
  // Vrai une fois React chargé. Avant, un bouton ne ferait rien et l'appui serait perdu : la cloche est alors un lien
  // vers la page des notifications, qui montre la même chose.
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  const [ouvert, setOuvert] = useState(false);
  const [onglet, setOnglet] = useState<"activite" | "aFaire">("activite");
  const [enCours, demarrer] = useTransition();
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);

  const items = notifications?.items ?? [];
  const nonLues = notifications?.unread ?? 0;
  const aFaireTotal = (aFaire ?? []).reduce((total, l) => total + l.n, 0);
  const point = nonLues > 0 || aFaireTotal > 0;

  // Fermer : Échap (le focus revient à la cloche) ou un clic hors du panneau
  useEffect(() => {
    if (!ouvert) return;
    const clavier = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOuvert(false);
        bouton.current?.focus();
      }
    };
    const clic = (event: MouseEvent) => {
      if (racine.current && !racine.current.contains(event.target as Node)) setOuvert(false);
    };
    document.addEventListener("keydown", clavier);
    document.addEventListener("mousedown", clic);
    return () => {
      document.removeEventListener("keydown", clavier);
      document.removeEventListener("mousedown", clic);
    };
  }, [ouvert]);

  function texte(item: Item) {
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
  }

  function ouvrir(item: Item) {
    const adresse = adresseNotificationAdmin(item.kind);
    demarrer(async () => {
      if (!item.read) await marquerNotificationLue({ kind: item.kind, id: item.id });
      setOuvert(false);
      router.push(adresse);
      router.refresh();
    });
  }

  const nom = t("bouton", { count: nonLues + aFaireTotal });
  const dessin = (
    <>
      <Icon name="bell" className="size-4.5" />
      {point && (
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-2.5 size-2 rounded-full bg-destructive ring-2 ring-background"
        />
      )}
    </>
  );

  return (
    <div ref={racine} className="relative">
      {pret ? (
        <button
          ref={bouton}
          type="button"
          aria-expanded={ouvert}
          aria-controls={panneauId}
          aria-label={nom}
          data-visite="admin-cloche"
          onClick={() => setOuvert((v) => !v)}
          className={ROND}
        >
          {dessin}
        </button>
      ) : (
        <a href="/admin/notifications" aria-label={nom} data-visite="admin-cloche" className={ROND}>
          {dessin}
        </a>
      )}
      {ouvert && (
        <div
          id={panneauId}
          role="region"
          aria-label={t("titre")}
          className="absolute right-0 z-40 mt-2 flex w-96 max-w-screen flex-col overflow-hidden rounded-card border border-card-line bg-card text-foreground shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-item font-bold">{t("titre")}</h2>
            {nonLues > 0 && (
              <button
                type="button"
                disabled={enCours}
                onClick={() =>
                  demarrer(async () => {
                    await toutMarquerLu();
                    router.refresh();
                  })
                }
                className="min-h-button rounded-button px-2 text-small font-semibold text-primary hover:underline disabled:opacity-60"
              >
                {t("toutLu")}
              </button>
            )}
          </div>
          <div
            role="tablist"
            aria-label={t("titre")}
            className="flex gap-1 border-b border-border px-2"
          >
            {(["activite", ...(aFaire !== null ? (["aFaire"] as const) : [])] as const).map((o) => (
              <button
                key={o}
                type="button"
                role="tab"
                aria-selected={onglet === o}
                onClick={() => setOnglet(o)}
                className={cn(
                  "min-h-button border-b-2 px-3 text-small font-semibold",
                  onglet === o
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground",
                )}
              >
                {o === "activite"
                  ? t("activite", { count: nonLues })
                  : t("aFaire", { count: aFaireTotal })}
              </button>
            ))}
          </div>
          <div role="tabpanel" className="max-h-96 overflow-y-auto overscroll-contain">
            {onglet === "activite" ? (
              items.length === 0 ? (
                <p className="px-4 py-6 text-small text-muted-foreground">{t("vide")}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {items.map((item) => (
                    <li key={`${item.kind}-${item.id}`}>
                      <button
                        type="button"
                        disabled={enCours}
                        onClick={() => ouvrir(item)}
                        className={cn(
                          "flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
                          !item.read && "bg-primary/5",
                        )}
                      >
                        <Icon
                          name={ICONE[item.kind]}
                          className="mt-0.5 size-4 shrink-0 text-primary"
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-small text-foreground">{texte(item)}</span>
                          <span className="text-meta text-muted-foreground">
                            {format.relativeTime(new Date(item.created_at), maintenant)}
                          </span>
                        </span>
                        {!item.read && (
                          <>
                            <span className="sr-only">{t("nonLue")}</span>
                            <span
                              aria-hidden="true"
                              className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                            />
                          </>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            ) : (aFaire ?? []).length === 0 ? (
              <p className="px-4 py-6 text-small text-muted-foreground">{t("aFaireVide")}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {(aFaire ?? []).map((l) => (
                  <li key={l.cle}>
                    <Link
                      prefetch={false}
                      href={l.href}
                      onClick={() => setOuvert(false)}
                      className="flex min-h-button items-center justify-between gap-3 px-4 py-3 text-small hover:bg-muted"
                    >
                      {ta(`${l.cle}.titre`, { count: l.n })}
                      <Icon
                        name="chevron-right"
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link
            prefetch={false}
            href="/admin/notifications"
            onClick={() => setOuvert(false)}
            className="flex min-h-button items-center justify-center border-t border-border px-4 text-small font-semibold text-primary hover:underline"
          >
            {t("toutVoir")}
          </Link>
        </div>
      )}
    </div>
  );
}
