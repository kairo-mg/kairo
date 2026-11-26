import { checkinFilterSchema, hasModule } from "@kairo/core";
import { Squelette, ZoneEnChargement } from "@kairo/ui/components/squelette";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority, getAdminContext } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { ContenuPointage } from "./contenu-pointage";

// Lot P6 · P6-05 · Les vérifications d'abord (session, rôle accueil, pasteur ou super admin, filtres, module
// Présences : 307 et 404 vrais, e2e/admin/codes-http.spec.ts), toutes lues dans le contexte déjà chargé par le gabarit
// (admin_context) ; puis le squelette, et le contenu (contenu-pointage.tsx) arrive sous <Suspense>.
export default async function CheckinPage({
  searchParams,
}: {
  searchParams: Promise<{ culte?: string; q?: string; fiche?: string }>;
}) {
  const [authority, contexte, db, params, access, community] = await Promise.all([
    getActiveChurchAuthority(),
    getAdminContext(),
    getServerSupabase(),
    searchParams,
    verifierAccesAdmin(),
    getCurrentCommunity(),
  ]);
  if (!authority || !contexte || !db) redirect("/admin/connexion");
  if (
    !authority.isSuperAdmin &&
    !authority.roles.some((role) => role === "pastor" || role === "welcome")
  )
    notFound();
  const filters = checkinFilterSchema.safeParse({
    serviceId: params.culte || undefined,
    membershipId: params.fiche,
    query: params.q,
  });
  if (!filters.success) notFound();
  if (!hasModule(contexte.modules, "presences")) notFound();
  const tg = await getTranslations("admin.gabarit");
  return (
    // La clé suit l'adresse : changer de culte, de recherche ou de fiche montre le squelette, puis le nouveau contenu
    <Suspense
      key={JSON.stringify([filters.data, params.fiche])}
      fallback={<SquelettePointage libelle={tg("chargement")} />}
    >
      <ContenuPointage
        db={db}
        church={authority.eglise}
        filters={filters.data}
        fiche={params.fiche}
        access={access}
        community={community}
      />
    </Suspense>
  );
}

// La forme du pointage : le titre, le choix du culte et la recherche, la caméra, des fiches
function SquelettePointage({ libelle }: { libelle: string }) {
  return (
    <ZoneEnChargement libelle={libelle} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Squelette className="h-8 w-40 rounded-chip" />
        <Squelette className="h-4 w-56 rounded-chip" />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Squelette className="h-11 w-56 rounded-field" />
        <Squelette className="h-11 flex-1 rounded-field" />
        <Squelette className="h-11 w-28 rounded-button" />
      </div>
      <Squelette className="h-40 w-full" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Squelette key={i} className="h-14" />
        ))}
      </div>
    </ZoneEnChargement>
  );
}
