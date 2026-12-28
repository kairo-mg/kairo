"use client";

import { correspondAuNom } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState, useTransition } from "react";
import { pointerALaBorne, type ResultatBorne } from "./actions";

// Lot D4 · La borne d'accueil sur tablette (planche « pointage ») : un écran plein, sans le gabarit de
// l'administration, posé PAR-DESSUS lui (les gardes de l'administration restent actifs : double authentification,
// déconnexion après inactivité, données hors ligne). Le compteur, la recherche, une grille de cartes à toucher.
// Un toucher pointe la présence tout de suite (affichage immédiat), la base confirme ; si elle refuse, la carte revient
// et le dit. Aucune donnée sensible : le prénom et le nom seulement, comme la liste hors ligne.
type Personne = { person_id: string; first_name: string; last_name: string; present: boolean };

export function BornePointage({
  serviceId,
  titre,
  sousTitre,
  personnes,
  presents,
  detail,
  logo,
}: {
  serviceId: string;
  titre: string;
  sousTitre: string;
  personnes: Personne[];
  presents: number;
  /** « dont N visiteurs · N enfants », ou rien si le résumé n'a pas été lu */
  detail: string | null;
  /** L'adresse publique du logo de la communauté, ou rien */
  logo: string | null;
}) {
  const t = useTranslations("admin.borne");
  const [liste, setListe] = useState(personnes);
  const [total, setTotal] = useState(presents);
  const [recherche, setRecherche] = useState("");
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [, demarrer] = useTransition();
  const [enCours, setEnCours] = useState<ReadonlySet<string>>(new Set());

  const marquer = (id: string, present: boolean) =>
    setListe((avant) => avant.map((p) => (p.person_id === id ? { ...p, present } : p)));

  function pointer(p: Personne) {
    if (p.present || enCours.has(p.person_id)) return;
    const nom = `${p.first_name} ${p.last_name}`;
    marquer(p.person_id, true);
    setTotal((n) => n + 1);
    setEnCours((avant) => new Set(avant).add(p.person_id));
    demarrer(async () => {
      let resultat: ResultatBorne;
      try {
        resultat = await pointerALaBorne({ serviceId, personId: p.person_id });
      } catch {
        resultat = "unavailable";
      }
      setEnCours((avant) => {
        const suite = new Set(avant);
        suite.delete(p.person_id);
        return suite;
      });
      if (resultat === "recorded") {
        setMessage({ texte: t("pointe", { nom }), erreur: false });
        // Le compteur en direct du pointage se relit (même événement que le pointage hors ligne)
        window.dispatchEvent(new Event("kairo:attendance-changed"));
        return;
      }
      marquer(p.person_id, false);
      setTotal((n) => n - 1);
      setMessage({ texte: t(`erreurs.${resultat}`, { nom }), erreur: true });
    });
  }

  const affichees = liste.filter((p) => correspondAuNom(recherche, p.first_name, p.last_name));

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background pt-safe">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          {logo !== null && (
            // Une balise <img> simple : un logo SVG ne doit jamais être servi en ligne dans la page (fiche V01-10)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt=""
              width={44}
              height={44}
              className="size-11 shrink-0 rounded-xl bg-brand object-cover"
            />
          )}
          <div className="flex min-w-0 flex-col">
            <h1 className="text-display font-bold text-foreground">{titre}</h1>
            <p className="text-small text-muted-foreground">{sousTitre}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <p className="flex flex-col items-end" aria-live="polite">
            <span className="text-meta text-muted-foreground">{t("presents")}</span>
            <span
              data-testid="borne-total"
              className="text-display font-medium text-brand-dark tabular-nums"
            >
              {total}
            </span>
            {detail !== null && <span className="text-meta text-muted-foreground">{detail}</span>}
          </p>
          <Link
            prefetch={false}
            href={`/admin/qr?culte=${serviceId}`}
            data-touche="principal"
            className="inline-flex min-h-button items-center gap-2 rounded-button bg-primary px-4 text-small font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="qr" className="size-4.5" />
            {t("qr")}
          </Link>
          <Link
            prefetch={false}
            href={`/admin/pointage?culte=${serviceId}`}
            data-touche="contour"
            className="inline-flex min-h-button items-center gap-2 rounded-button border border-border bg-card px-4 text-small font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="close" className="size-4.5" />
            {t("quitter")}
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-6 py-5">
        <div className="flex flex-wrap items-end gap-3">
          {/* Planche : la loupe dans le champ, l'étiquette lue par les lecteurs d'écran */}
          <label className="relative flex min-w-60 flex-1 flex-col">
            <span className="sr-only">{t("rechercher")}</span>
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder={t("rechercher")}
              maxLength={60}
              autoComplete="off"
              className="pl-10"
            />
          </label>
          <Link
            prefetch={false}
            href="/admin/fideles/ajouter"
            data-touche="contour"
            className="inline-flex min-h-button items-center gap-2 rounded-button border border-primary px-4 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="plus" className="size-4.5" />
            {t("nouveau")}
          </Link>
        </div>

        <p
          role="status"
          className={message?.erreur ? "text-small text-destructive" : "text-small text-success"}
        >
          {message?.texte ?? ""}
        </p>

        {affichees.length === 0 ? (
          <p className="rounded-card border border-card-line bg-card p-5 text-item text-muted-foreground">
            {t("aucun")}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {affichees.map((p) => {
              const nom = `${p.first_name} ${p.last_name}`;
              return (
                <li key={p.person_id}>
                  <button
                    type="button"
                    onClick={() => pointer(p)}
                    aria-pressed={p.present}
                    aria-label={p.present ? t("present", { nom }) : t("pointer", { nom })}
                    className={`flex min-h-14 w-full items-center gap-2.5 rounded-card border px-3 py-2.5 text-left transition-colors active:scale-98 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                      p.present
                        ? "border-primary bg-primary/10"
                        : "border-border bg-card hover:bg-muted"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-meta font-bold text-brand-dark"
                    >
                      {p.first_name.charAt(0)}
                      {p.last_name.charAt(0)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-item font-semibold text-foreground">
                      {nom}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
                        p.present ? "bg-primary text-primary-foreground" : "border-2 border-border"
                      }`}
                    >
                      {p.present && <Icon name="check" className="size-4" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-small text-muted-foreground">{t("aide")}</p>
      </main>
    </div>
  );
}
