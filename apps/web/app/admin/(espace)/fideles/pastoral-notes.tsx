"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations, useFormatter } from "next-intl";
import type { PastoralNote } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import {
  createPastoralNote,
  readNoteHolds,
  readPastoralNotes,
  setNoteHold,
} from "./pastoral-note-actions";

export function PastoralNotes({
  membershipId,
  canWrite,
  canHold = false,
  timezone,
}: {
  membershipId: string;
  canWrite: boolean;
  // V05-11 : le pasteur principal peut garder une note (conservation légale)
  canHold?: boolean;
  timezone: string;
}) {
  const t = useTranslations("admin.pastoralNotes");
  const format = useFormatter();
  const [notes, setNotes] = useState<PastoralNote[] | null>(null);
  // Vrai une fois React chargé (même modèle que la connexion de l'administration). Avant, le bouton reste désactivé :
  // un envoi partirait comme un formulaire ordinaire, en GET, avec le texte de la note dans l'adresse. Le texte saisi
  // avant ce moment n'est pas perdu : le champ n'est pas piloté par React (il était vidé à l'hydratation, et le bouton
  // restait désactivé ; vu en e2e sous charge, sensitive-access.spec.ts).
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  // Le bouton reste grisé tant que le champ est vide (planche) : suivi à la saisie, et relu une fois React chargé (un
  // texte saisi avant compte aussi)
  const [rempli, setRempli] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<"saved" | "error" | null>(null);
  const [holds, setHolds] = useState<Set<string>>(new Set());
  const generation = useRef(0);
  useEffect(() => {
    // Les notes restent en mémoire uniquement ; quitter l’onglet les masque sans nouvelle lecture implicite.
    const hide = () => {
      if (document.hidden) {
        setNotes(null);
        generation.current++;
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  async function read() {
    const request = ++generation.current;
    setPending(true);
    setNotes(null);
    setStatus(null);
    try {
      const result = await readPastoralNotes(membershipId);
      // Une réponse ancienne ne doit pas réafficher des données masquées en quittant l’onglet.
      if (request !== generation.current || document.hidden) return;
      if (result.ok) {
        setNotes(result.notes);
        if (canHold) setHolds(new Set(await readNoteHolds(membershipId)));
      } else setStatus("error");
    } catch {
      setStatus("error");
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      aria-labelledby="pastoral-notes"
      className="flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5"
    >
      <h2 id="pastoral-notes" className="text-title font-semibold">
        {t("title")}
      </h2>
      <p className="text-small text-muted-foreground">{t("privacy")}</p>
      {canHold && <p className="text-small text-muted-foreground">{t("holdHelp")}</p>}
      <div className="flex flex-wrap gap-2">
        {/* Désactivé avant que React soit chargé : un appui trop tôt était perdu (comme le journal des visites) */}
        <Button
          type="button"
          variant="outline"
          disabled={!pret || pending}
          onClick={() => void read()}
        >
          {t(pending ? "loading" : "read")}
        </Button>
        {notes !== null && (
          <Button type="button" variant="outline" onClick={() => setNotes(null)}>
            {t("hide")}
          </Button>
        )}
      </div>
      {notes !== null &&
        (notes.length === 0 ? (
          <p className="text-item">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {notes.map((note) => (
              <li
                key={note.id}
                className="flex min-w-0 flex-col gap-2 rounded-card bg-background p-3"
              >
                <p className="text-small text-muted-foreground">
                  {format.dateTime(new Date(note.created_at), {
                    dateStyle: "long",
                    timeStyle: "short",
                    timeZone: timezone,
                  })}
                  {note.restricted ? ` · ${t("restricted")}` : ""}
                </p>
                <p className="whitespace-pre-wrap break-words text-item">{note.body}</p>
                {canHold && (
                  <div className="flex flex-wrap items-center gap-2">
                    {holds.has(note.id) && (
                      <span className="text-small font-semibold text-foreground">{t("held")}</span>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending}
                      onClick={() => {
                        const garder = !holds.has(note.id);
                        void setNoteHold({ noteId: note.id, garder }).then((ok) => {
                          if (!ok) return setStatus("error");
                          setHolds((avant) => {
                            const apres = new Set(avant);
                            if (garder) apres.add(note.id);
                            else apres.delete(note.id);
                            return apres;
                          });
                        });
                      }}
                    >
                      {holds.has(note.id) ? t("unhold") : t("hold")}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ))}
      {canWrite && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const formulaire = event.currentTarget;
            const body = String(new FormData(formulaire).get("body") ?? "").trim();
            if (!body) {
              setStatus("error");
              return;
            }
            setPending(true);
            setStatus(null);
            setNotes(null);
            void createPastoralNote({ membershipId, body })
              .then((ok) => {
                setStatus(ok ? "saved" : "error");
                if (ok) {
                  formulaire.reset();
                  setRempli(false);
                }
              })
              .catch(() => setStatus("error"))
              .finally(() => setPending(false));
          }}
        >
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("body")}
            <textarea
              name="body"
              required
              maxLength={10000}
              rows={5}
              ref={(champ) => {
                if (champ !== null && champ.value.trim() !== "" && !rempli) setRempli(true);
              }}
              onInput={(event) => setRempli(event.currentTarget.value.trim() !== "")}
              className="w-full rounded-field border border-input bg-background p-3 text-item outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <Button type="submit" disabled={!pret || pending || !rempli}>
            {t("save")}
          </Button>
        </form>
      )}
      {status && (
        <p role={status === "error" ? "alert" : "status"} className="text-item">
          {t(status)}
        </p>
      )}
    </section>
  );
}

// Aucun abonnement : la valeur ne change qu'une fois, au passage du serveur au navigateur
function sansAbonnement() {
  return () => {};
}
