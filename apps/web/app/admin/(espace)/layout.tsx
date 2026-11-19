import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAdminChurchIds, getSessionUser } from "../../../lib/auth";

// V02-11 · Le garde de TOUTE l'administration (sauf /admin/connexion et /admin/invitation, hors de ce groupe) :
//   - une session avec un rôle d'administration dans cette communauté ;
//   - ET la double authentification vérifiée (aal2). Une session aal1 (mot de passe seulement) est renvoyée à
//     /admin/connexion, qui demande le code.
// Ce garde protège l'ÉCRAN ; la base protège les DONNÉES (has_role exige aal2) : un appel direct à l'API avec un mot de
// passe volé ne lit rien non plus. Le gabarit de l'administration (barre du haut, menu) s'ajoutera ici avec V02-12.
export default async function EspaceAdministrationLayout({ children }: { children: ReactNode }) {
  const [utilisateur, eglises] = await Promise.all([getSessionUser(), getAdminChurchIds()]);
  if (utilisateur === null || eglises.length === 0 || utilisateur.aal !== "aal2") {
    redirect("/admin/connexion");
  }
  return children;
}
