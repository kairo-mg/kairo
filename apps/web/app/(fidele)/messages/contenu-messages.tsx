import type { SessionClient } from "@kairo/db";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { FUSEAU_DE_REPLI, fuseauDeLEgliseDuFidele } from "../../../lib/fidele";
import { PucePublic } from "./puce-public";

// Lot P3 (suite) · La liste des messages, rendue sous <Suspense> par page.tsx APRÈS les vérifications (communauté,
// fiche) : ce composant ne redirige jamais. Les messages et le fuseau de SON église (pour la date) sont lus EN MÊME
// TEMPS, lancés par la page en même temps que la fiche.
export function lireMessages(supabase: SessionClient | null, communityId: string) {
  return supabase
    ? Promise.all([
        supabase.rpc("my_messages", { p_community: communityId }),
        fuseauDeLEgliseDuFidele(supabase, communityId),
      ])
    : Promise.resolve([{ data: [] }, { timeZone: FUSEAU_DE_REPLI }] as const);
}

export async function ContenuMessages({ lecture }: { lecture: ReturnType<typeof lireMessages> }) {
  const [[{ data }, { timeZone }], t, format] = await Promise.all([
    lecture,
    getTranslations("fidele.messages"),
    getFormatter(),
  ]);
  const messages = data ?? [];
  return (
    <>
      {messages.length === 0 ? (
        <p className="text-item text-muted-foreground">{t("vide")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-card border border-card-line bg-card">
          {messages.map((m) => (
            <li key={m.id}>
              <Link
                prefetch={false}
                href={`/messages/${m.id}`}
                className="flex min-h-button flex-col gap-1.5 px-4 py-3.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <PucePublic type={m.target_type} nom={m.target_name} />
                  {m.read_at === null && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-meta font-semibold text-primary-foreground">
                      {t("nouveau")}
                    </span>
                  )}
                </span>
                <span
                  className={`text-item text-foreground ${m.read_at === null ? "font-bold" : "font-semibold"}`}
                >
                  {m.title}
                </span>
                <span className="text-small text-muted-foreground">
                  {format.dateTime(new Date(m.sent_at), { dateStyle: "full", timeZone })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
