// Lit les sections d'une page légale depuis fr.json (legal.<page>.sections). Chaque section est un objet : « titre »,
// puis des paragraphes (une chaîne) et des listes (un objet de chaînes), dans l'ordre du fichier. Une forme inattendue
// fait échouer la page plutôt que d'afficher un texte légal incomplet.

export type BlocLegal =
  { type: "texte"; cle: string; texte: string } | { type: "liste"; cle: string; points: string[] };

export type SectionLegale = { id: string; titre: string; blocs: BlocLegal[] };

const estObjet = (valeur: unknown): valeur is Record<string, unknown> =>
  typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);

function lireBloc(cle: string, valeur: unknown): BlocLegal {
  if (typeof valeur === "string") return { type: "texte", cle, texte: valeur };
  if (estObjet(valeur)) {
    const points = Object.values(valeur);
    if (points.length > 0 && points.every((point) => typeof point === "string")) {
      return {
        type: "liste",
        cle,
        points: points.filter((p): p is string => typeof p === "string"),
      };
    }
  }
  throw new Error(`Page légale : bloc « ${cle} » mal formé`);
}

export function lireSectionsLegales(valeur: unknown): SectionLegale[] {
  if (!estObjet(valeur)) throw new Error("Page légale : sections absentes");
  const sections = Object.entries(valeur).map(([id, section]) => {
    if (!estObjet(section) || typeof section.titre !== "string") {
      throw new Error(`Page légale : section « ${id} » sans titre`);
    }
    const blocs = Object.entries(section)
      .filter(([cle]) => cle !== "titre")
      .map(([cle, bloc]) => lireBloc(`${id}.${cle}`, bloc));
    if (blocs.length === 0) throw new Error(`Page légale : section « ${id} » vide`);
    return { id, titre: section.titre, blocs };
  });
  if (sections.length === 0) throw new Error("Page légale : aucune section");
  return sections;
}
