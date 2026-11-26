import { usesWelcomeDirectory } from "../../../../lib/admin/visibility";
import { WelcomeDirectory } from "./welcome-directory";
import { peopleFilterSchema } from "@kairo/core";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getActiveChurch, getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { ContenuFideles } from "./contenu-fideles";

// V03-08 · La liste des fidèles de l'église ACTIVE (planche v1.6, écran « fideles ») : recherche par nom, filtres par
// tribu et par appartenance. La RLS montre à chacun son périmètre (pasteur, super admin, accueil : toute l'église ;
// responsable de tribu : sa tribu ; responsable de département : son département).
// La recherche compare les noms ICI, côté serveur : le texte saisi n'est jamais assemblé dans une requête.
// Colonnes de la planche qui arrivent avec leurs données : « Dernière présence » (0.4.0), « Suivi » (0.5.0) ; boutons
// « Ajouter une fiche » (V03-07), « Exporter en Excel » et « Fusionner des doublons » (plus tard).
// Lot P6 · P6-05 · Les vérifications d'abord (église active, session, rôle) : la redirection reste un vrai 307 ; puis
// le squelette, et la liste (contenu-fideles.tsx) arrive sous <Suspense>.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.fideles");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function FidelesPage({ searchParams }: Props) {
  const [eglise, supabase] = await Promise.all([getActiveChurch(), getServerSupabase()]);
  if (eglise === null || supabase === null) redirect("/admin/connexion");
  const autorite = await getActiveChurchAuthority();
  const brut = await searchParams;
  if (autorite && usesWelcomeDirectory(autorite))
    return (
      <WelcomeDirectory
        church={eglise}
        query={typeof brut.q === "string" ? brut.q.slice(0, 100) : ""}
      />
    );
  const filtre = peopleFilterSchema.parse({
    q: typeof brut.q === "string" ? brut.q : undefined,
    tribu: typeof brut.tribu === "string" && brut.tribu !== "" ? brut.tribu : undefined,
    statut: typeof brut.statut === "string" && brut.statut !== "" ? brut.statut : undefined,
  });
  const tg = await getTranslations("admin.gabarit");
  return (
    // La clé suit les filtres : changer de recherche, de tribu ou de statut montre le squelette, puis la nouvelle liste
    <Suspense
      key={JSON.stringify(filtre)}
      fallback={<SqueletteFideles libelle={tg("chargement")} />}
    >
      <ContenuFideles supabase={supabase} eglise={eglise} autorite={autorite} filtre={filtre} />
    </Suspense>
  );
}

// La forme de la liste : le titre, les filtres, des lignes
function SqueletteFideles({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Squelette className="h-8 w-48 rounded-chip" />
        <Squelette className="h-4 w-36 rounded-chip" />
      </div>
      <div className="flex flex-wrap gap-3">
        <Squelette className="h-11 w-64 rounded-field" />
        <Squelette className="h-11 w-40 rounded-field" />
        <Squelette className="h-11 w-40 rounded-field" />
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Squelette key={i} className="h-14 w-full" />
        ))}
      </div>
    </ZoneEnChargement>
  );
}
