import { OfflinePrivacy } from "./offline-privacy";
import { getPublicStorageUrl, offlineScopeKey } from "@kairo/core";
import {
  AdminAvatar,
  AdminShell,
  AdminTopBar,
  RailFooter,
  RailLabel,
  RailSection,
  railItemVariants,
} from "@kairo/ui/components/admin-shell";
import { Icon } from "@kairo/ui/components/icon";
import { RailPinButton } from "@kairo/ui/components/rail-pin-button";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { RAIL_COOKIE, RAIL_COOKIE_PATH, adminMenu, initials } from "../../../lib/admin/menu";
import { verifierAccesAdmin } from "../../../lib/admin/acces";
import { getActiveChurchAuthority, getAdminChurches } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";
import { MenuAdministration } from "./menu-administration";
import { SelecteurEglise } from "./selecteur-eglise";
import { SurveillanceInactivite } from "./surveillance-inactivite";

// V02-11 · Le garde de TOUTE l'administration (sauf /admin/connexion et /admin/invitation, hors de ce groupe) :
//   - une session avec un rôle d'administration dans cette communauté ;
//   - ET la double authentification vérifiée (aal2). Une session aal1 (mot de passe seulement) est renvoyée à
//     /admin/connexion, qui demande le code.
// Ce garde protège l'ÉCRAN ; la base protège les DONNÉES (has_role exige aal2) : un appel direct à l'API avec un mot de
// passe volé ne lit rien non plus.
//
// V02-12 · Puis le gabarit (planche v1.6) : barre du haut (logo, communauté, église active et son sélecteur, V02-13,
// initiales), menu à gauche selon l'église active, « garder le menu ouvert » mémorisé, déconnexion.
export default async function EspaceAdministrationLayout({ children }: { children: ReactNode }) {
  // La MÊME vérification que la page de connexion (lib/admin/acces.ts) : jamais de boucle entre les deux
  const acces = await verifierAccesAdmin();
  if (!acces.ok) redirect("/admin/connexion");
  const { eglise, personne } = acces;

  const [community, jar, eglises, autorite] = await Promise.all([
    getCurrentCommunity(),
    cookies(),
    getAdminChurches(),
    getActiveChurchAuthority(),
  ]);
  if (community === null) notFound();

  const db = await getServerSupabase();
  // Les lectures du gabarit partent en même temps (lot 31) ; « À faire cette semaine » (V07-10) seulement pour le
  // pasteur et le super admin (la base le revérifie et refuse sinon : pas de compteur)
  const pasteurOuAdmin = eglise.isSuperAdmin || (autorite?.roles ?? []).includes("pastor");
  const [modules, t, sensitiveNotes, aFaire] = await Promise.all([
    db ? db.rpc("church_modules", { p_church: eglise.id }) : null,
    getTranslations("admin.gabarit"),
    db ? db.rpc("has_sensitive_access", { p_church: eglise.id, p_scope: "pastoral_notes" }) : null,
    db && pasteurOuAdmin ? db.rpc("dashboard_todo", { p_church: eglise.id }) : null,
  ]);
  const aFaireTotal = aFaire?.error ? 0 : (aFaire?.data?.[0]?.total ?? 0);
  // Règle 9 : l'adresse d'un fichier du stockage se construit par packages/core. Le logo n'est jamais en dur.
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const ouvert = jar.get(RAIL_COOKIE)?.value === "1";
  const nom = `${personne.firstName} ${personne.lastName}`.trim();

  return (
    <AdminShell
      navLabel={t("menu")}
      skipLabel={t("allerAuContenu")}
      railOpen={ouvert}
      topBar={
        <AdminTopBar
          logo={
            logo !== null && (
              // Une balise <img> simple : un logo SVG ne doit jamais être servi en ligne dans la page (fiche V01-10)
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt=""
                width={26}
                height={26}
                className="size-6.5 rounded-md bg-brand object-cover"
              />
            )
          }
          organization={community.name}
          context={<SelecteurEglise eglises={eglises} active={eglise} />}
          actions={<AdminAvatar initials={initials(personne.firstName, personne.lastName)} />}
        />
      }
      rail={
        <>
          {adminMenu({
            isSuperAdmin: eglise.isSuperAdmin,
            isPrincipalPastor: autorite?.isPrincipalPastor === true,
            roles: autorite?.roles ?? [],
            hasSensitiveNotes: sensitiveNotes?.data === true,
            modules: (modules?.data ?? []).filter((m) => m.enabled).map((m) => m.module_key),
            aFaire: aFaireTotal,
          }).map((groupe) => (
            <div key={groupe.title ?? "principal"} className="flex flex-col gap-1">
              {groupe.title !== undefined && <RailSection title={t(groupe.title)} />}
              <MenuAdministration
                items={groupe.items.map((element) => ({
                  ...element,
                  label: t(element.label),
                  compteur:
                    element.count === undefined
                      ? undefined
                      : {
                          n: element.count,
                          libelle: t("aFaireCompteur", { count: element.count }),
                        },
                }))}
              />
            </div>
          ))}
          <RailFooter person={nom}>
            {/* V02-16 : ses appareils connectés, et la déconnexion à distance */}
            <MenuAdministration
              items={[
                // V08-02 : un retour pendant la bêta, pour chaque responsable
                { href: "/admin/avis", label: t("avis"), icon: "megaphone" },
                { href: "/admin/appareils", label: t("appareils"), icon: "device" },
              ]}
            />
            <RailPinButton
              initialOpen={ouvert}
              openLabel={t("garderOuvert")}
              closeLabel={t("replier")}
              cookieName={RAIL_COOKIE}
              cookiePath={RAIL_COOKIE_PATH}
            />
            <form action="/auth/deconnexion" method="post">
              <input type="hidden" name="espace" value="admin" />
              <button type="submit" className={railItemVariants({ active: false })}>
                <Icon name="sign-out" />
                <RailLabel>{t("deconnexion")}</RailLabel>
              </button>
            </form>
          </RailFooter>
        </>
      }
    >
      <OfflinePrivacy
        scope={offlineScopeKey({
          communityId: community.id,
          userId: acces.utilisateur.userId,
          churchId: eglise.id,
        })}
        sessionId={acces.utilisateur.sessionId}
        enabled={
          (autorite?.isSuperAdmin === true ||
            autorite?.roles.some((role) => role === "pastor" || role === "welcome") === true) &&
          (modules?.data ?? []).some(
            (module) => module.module_key === "presences" && module.enabled,
          )
        }
      />
      {children}
      {/* V02-16 : avertissement à 25 minutes sans activité, déconnexion à 30 */}
      <SurveillanceInactivite />
    </AdminShell>
  );
}
