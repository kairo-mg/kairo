import { getPublicStorageUrl } from "@kairo/core";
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
import {
  getActiveChurch,
  getAdminChurchIds,
  getCurrentPerson,
  getSessionUser,
} from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { MenuAdministration } from "./menu-administration";

// V02-11 · Le garde de TOUTE l'administration (sauf /admin/connexion et /admin/invitation, hors de ce groupe) :
//   - une session avec un rôle d'administration dans cette communauté ;
//   - ET la double authentification vérifiée (aal2). Une session aal1 (mot de passe seulement) est renvoyée à
//     /admin/connexion, qui demande le code.
// Ce garde protège l'ÉCRAN ; la base protège les DONNÉES (has_role exige aal2) : un appel direct à l'API avec un mot de
// passe volé ne lit rien non plus.
//
// V02-12 · Puis le gabarit (planche v1.6) : barre du haut (logo, communauté, église active, initiales), menu à gauche
// selon l'église active, « garder le menu ouvert » mémorisé, déconnexion.
export default async function EspaceAdministrationLayout({ children }: { children: ReactNode }) {
  const [utilisateur, eglises] = await Promise.all([getSessionUser(), getAdminChurchIds()]);
  if (utilisateur === null || eglises.length === 0 || utilisateur.aal !== "aal2") {
    redirect("/admin/connexion");
  }

  const [community, eglise, personne, jar] = await Promise.all([
    getCurrentCommunity(),
    getActiveChurch(),
    getCurrentPerson(),
    cookies(),
  ]);
  if (community === null) notFound();
  if (eglise === null || personne === null) redirect("/admin/connexion");

  const t = await getTranslations("admin.gabarit");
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
          context={eglise.name}
          actions={<AdminAvatar initials={initials(personne.firstName, personne.lastName)} />}
        />
      }
      rail={
        <>
          {adminMenu(eglise).map((groupe) => (
            <div key={groupe.title ?? "principal"} className="flex flex-col gap-1">
              {groupe.title !== undefined && <RailSection title={t(groupe.title)} />}
              <MenuAdministration
                items={groupe.items.map((element) => ({ ...element, label: t(element.label) }))}
              />
            </div>
          ))}
          <RailFooter person={nom}>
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
      {children}
    </AdminShell>
  );
}
