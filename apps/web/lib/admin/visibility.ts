// L'accueil utilise une projection minimale. Les autres rôles gardent leurs droits
// SQL propres ; cette décision d'affichage ne remplace jamais la sécurité en base.
export function usesWelcomeDirectory(authority: {
  isSuperAdmin: boolean;
  roles: readonly string[];
}) {
  return (
    authority.roles.includes("welcome") &&
    !authority.isSuperAdmin &&
    !authority.roles.includes("pastor")
  );
}
