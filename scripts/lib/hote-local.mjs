// Règle de sécurité de capture-app.mjs : le script ne visite QUE l'application lancée sur la machine.
// Une adresse est acceptée seulement si son nom d'hôte est « localhost » ou se termine par « .localhost »
// (vdh.localhost, eglise-test.localhost...), en http ou https, sans identifiant ni mot de passe.
// Les adresses IP (127.0.0.1, [::1]) sont refusées : on ne peut pas les confondre avec un autre domaine,
// mais la règle de l'équipe est « localhost ou *.localhost », sans exception.
export function estUrlLocale(texte) {
  let url;
  try {
    url = new URL(texte);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username !== "" || url.password !== "") return false; // http://localhost@evil.com mène à evil.com
  const hote = url.hostname; // déjà en minuscules, et en punycode pour un nom accentué
  return hote === "localhost" || (hote.endsWith(".localhost") && hote.length > ".localhost".length);
}

// Pour les requêtes de fond de la page (polices, données) : même règle, et on tolère aussi 127.0.0.1, adresse
// que l'application utilise pour joindre Supabase en local. Jamais pour l'adresse visitée.
export function estSousRessourceLocale(texte) {
  if (estUrlLocale(texte)) return true;
  try {
    const url = new URL(texte);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}
