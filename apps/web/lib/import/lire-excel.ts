import ExcelJS from "exceljs";

// V08-13 · Lire la première feuille d'un fichier .xlsx : la ligne 1 donne les titres, les suivantes les cellules.
// Fait par le SERVEUR (jamais dans le navigateur). Une formule rend son résultat, un lien son texte, une date un objet
// Date ; rien d'autre du classeur n'est lu ni exécuté.
export type FeuilleLue = { titres: string[]; lignes: unknown[][] };

function valeur(cellule: ExcelJS.CellValue): unknown {
  if (cellule === null || cellule === undefined) return "";
  if (cellule instanceof Date) return cellule;
  if (typeof cellule === "object") {
    if ("result" in cellule) return valeur(cellule.result as ExcelJS.CellValue);
    if ("text" in cellule) return String(cellule.text);
    if ("richText" in cellule) return cellule.richText.map((r) => r.text).join("");
    return "";
  }
  return cellule;
}

export async function lireExcel(
  contenu: ArrayBuffer,
  maxLignes: number,
): Promise<FeuilleLue | null> {
  const classeur = new ExcelJS.Workbook();
  try {
    await classeur.xlsx.load(contenu);
  } catch {
    return null;
  }
  const feuille = classeur.worksheets[0];
  if (!feuille) return null;
  const largeur = feuille.columnCount;
  const lire = (n: number) =>
    Array.from({ length: largeur }, (_, i) => valeur(feuille.getRow(n).getCell(i + 1).value));
  const titres = lire(1).map((t) => String(t ?? "").trim());
  const lignes: unknown[][] = [];
  for (let n = 2; n <= Math.min(feuille.rowCount, maxLignes + 1); n += 1) lignes.push(lire(n));
  return { titres, lignes };
}
