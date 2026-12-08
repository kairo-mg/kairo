// V02-13 · Le cookie de l'église active : l'identifiant de l'église choisie dans la barre du haut.
// HttpOnly (le navigateur n'a pas à le lire), limité à /admin, SameSite=Lax. Il ne donne AUCUN droit : le serveur ne le
// retient que si l'église est administrée par la personne (chooseActiveChurch, packages/core).
export const EGLISE_ACTIVE_COOKIE = "kairo-eglise-active";
export const EGLISE_ACTIVE_COOKIE_PATH = "/admin";
export const EGLISE_ACTIVE_DUREE = 60 * 60 * 24 * 365;
