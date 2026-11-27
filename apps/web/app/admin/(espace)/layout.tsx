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
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { RAIL_COOKIE, RAIL_COOKIE_PATH, adminMenu, initials } from "../../../lib/admin/menu";
import { aFaireDeLaSemaine } from "../../../lib/admin/a-faire";
import { verifierAccesAdmin } from "../../../lib/admin/acces";
import { getAdminContext } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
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

  // Lot P6 : les églises, les rôles, le pasteur principal, les modules et l'accès aux notes confidentielles viennent du
  // MÊME appel que la vérification d'accès (admin_context, déjà lu : cache de la requête)
  const [community, jar, contexte, t] = await Promise.all([
    getCurrentCommunity(),
    cookies(),
    getAdminContext(),
    getTranslations("admin.gabarit"),
  ]);
  if (community === null || contexte === null) notFound();
  const roles = contexte.roles;
  const modulesActifs = contexte.modules;
  // V07-10 « À faire cette semaine » seulement pour le pasteur et le super admin, module Présences actif (la base le
  // revérifie et refuse sinon : pas de compteur). Lu une fois par requête : le tableau de bord reprend cette lecture.
  const pasteurOuAdmin = eglise.isSuperAdmin || roles.includes("pastor");
  const aFaire =
    pasteurOuAdmin && modulesActifs.includes("presences")
      ? await aFaireDeLaSemaine(eglise.id)
      : null;
  const aFaireTotal = aFaire?.total ?? 0;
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
          context={<SelecteurEglise eglises={contexte.churches} active={eglise} />}
          actions={
            <>
              {/* Lot D3 · La cloche de la planche (« ka-bell ») : vers « À faire cette semaine », avec un point s'il
                  reste des actions. Seulement pour qui a ce compteur (pasteur, super admin, module Présences). */}
              {aFaire !== null && (
                <Link
                  href="/admin"
                  aria-label={t("aFaireCloche", { count: aFaireTotal })}
                  className="relative flex size-button items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <Icon name="bell" className="size-4.5" />
                  {aFaireTotal > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2.5 right-2.5 size-2 rounded-full bg-destructive ring-2 ring-background"
                    />
                  )}
                </Link>
              )}
              <AdminAvatar initials={initials(personne.firstName, personne.lastName)} />
            </>
          }
        />
      }
      rail={
        <>
          {adminMenu({
            isSuperAdmin: eglise.isSuperAdmin,
            isPrincipalPastor: contexte.isPrincipalPastor,
            roles,
            hasSensitiveNotes: contexte.hasSensitiveNotes,
            modules: modulesActifs,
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
                { href: "/admin/avis", label: t("avis"), icon: "chat" },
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
          (eglise.isSuperAdmin || roles.some((role) => role === "pastor" || role === "welcome")) &&
          modulesActifs.includes("presences")
        }
      />
      {children}
      {/* V02-16 : avertissement à 25 minutes sans activité, déconnexion à 30 */}
      <SurveillanceInactivite />
    </AdminShell>
  );
}
