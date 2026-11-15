// Lit la sortie de `supabase status -o json` : l'adresse et la clé PUBLIQUE de la base locale.
// La sortie peut contenir du bruit avant ou après le JSON (avertissement de version, ligne « Stopped services »).
// On ne renvoie JAMAIS le contenu de la sortie dans une erreur : elle contient des clés. Seulement sa forme.

function formeDe(sortie) {
  const lignes = sortie.split("\n");
  return `${lignes.length} ligne(s), ${sortie.length} caractère(s), commence par « ${lignes[0]?.slice(0, 1) ?? ""} »`;
}

// Renvoie { url, cle } ou { erreur } (un texte sans secret)
export function lireStatutSupabase(sortie) {
  const candidats = [];
  const debut = sortie.indexOf("{");
  const fin = sortie.lastIndexOf("}");
  if (debut !== -1 && fin > debut) candidats.push(sortie.slice(debut, fin + 1));
  for (const ligne of sortie.split("\n")) {
    const propre = ligne.trim();
    if (propre.startsWith("{") && propre.endsWith("}")) candidats.push(propre);
  }
  for (const candidat of candidats) {
    try {
      const json = JSON.parse(candidat);
      if (typeof json.API_URL === "string" && typeof json.PUBLISHABLE_KEY === "string") {
        return { url: json.API_URL, cle: json.PUBLISHABLE_KEY };
      }
      const champs = Object.keys(json).join(", ");
      return { erreur: `JSON lu, mais API_URL ou PUBLISHABLE_KEY absent (champs : ${champs})` };
    } catch {
      // essai suivant
    }
  }
  return { erreur: `aucun JSON lisible (${formeDe(sortie)})` };
}
