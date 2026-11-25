import ExcelJS from "exceljs";

// V07-09 · Les classeurs Excel des exports, fabriqués par le SERVEUR (jamais dans le navigateur avec toutes les
// données). Les lignes viennent des fonctions d'export de la base, qui vérifient les droits et journalisent l'export.
// Les montants arrivent en cents entiers et ne sont divisés par 100 qu'ici, pour la cellule (format à deux décimales).
// Une valeur texte (un nom, un titre) est écrite comme texte, jamais comme formule : un nom qui commence par « = »
// ne s'exécute pas à l'ouverture.

export type Traduire = (cle: string) => string;

export type LignePresence = {
  starts_at: string;
  service_title: string;
  first_name: string;
  last_name: string;
  method: string;
  is_visitor: boolean;
  status: string | null;
};

export type LigneDon = {
  donated_on: string;
  service_title: string | null;
  category_name: string;
  method_name: string;
  amount_cents: number;
  currency: string;
  is_named: boolean;
  donor_name: string | null;
};

const FORMAT_MONTANT = "#,##0.00";
// La méthode de pointage de la base, en clé de traduction (camelCase)
const METHODES: Record<string, string> = {
  qr_screen: "qrScreen",
  member_card: "memberCard",
  manual: "manual",
};

// Une date et une heure civiles dans le fuseau de l'église (« 2026-11-22 », « 10:00 »)
function civil(instant: string, timeZone: string): { jour: string; heure: string } {
  const morceaux = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const v = (type: string) => morceaux.find((m) => m.type === type)?.value ?? "";
  return { jour: `${v("year")}-${v("month")}-${v("day")}`, heure: `${v("hour")}:${v("minute")}` };
}

function enTete(feuille: ExcelJS.Worksheet, colonnes: { titre: string; largeur: number }[]) {
  feuille.columns = colonnes.map((c) => ({ header: c.titre, width: c.largeur }));
  feuille.getRow(1).font = { bold: true };
  feuille.views = [{ state: "frozen", ySplit: 1 }];
}

export async function classeurPresences(
  lignes: readonly LignePresence[],
  t: Traduire,
  timeZone: string,
): Promise<Buffer> {
  const classeur = new ExcelJS.Workbook();
  classeur.created = new Date();
  const feuille = classeur.addWorksheet(t("presences.feuille"));
  enTete(feuille, [
    { titre: t("presences.date"), largeur: 12 },
    { titre: t("presences.heure"), largeur: 8 },
    { titre: t("presences.culte"), largeur: 32 },
    { titre: t("presences.prenom"), largeur: 18 },
    { titre: t("presences.nom"), largeur: 18 },
    { titre: t("presences.methode"), largeur: 18 },
    { titre: t("presences.statut"), largeur: 16 },
    { titre: t("presences.visiteur"), largeur: 10 },
  ]);
  for (const l of lignes) {
    const { jour, heure } = civil(l.starts_at, timeZone);
    feuille.addRow([
      jour,
      heure,
      l.service_title,
      l.first_name,
      l.last_name,
      t(`methode.${METHODES[l.method] ?? "manual"}`),
      l.status ? t(`statut.${l.status}`) : "",
      l.is_visitor ? t("oui") : t("non"),
    ]);
  }
  return Buffer.from(await classeur.xlsx.writeBuffer());
}

export async function classeurDons(lignes: readonly LigneDon[], t: Traduire): Promise<Buffer> {
  const classeur = new ExcelJS.Workbook();
  classeur.created = new Date();
  const feuille = classeur.addWorksheet(t("dons.feuille"));
  enTete(feuille, [
    { titre: t("dons.date"), largeur: 12 },
    { titre: t("dons.culte"), largeur: 30 },
    { titre: t("dons.categorie"), largeur: 16 },
    { titre: t("dons.mode"), largeur: 18 },
    { titre: t("dons.montant"), largeur: 14 },
    { titre: t("dons.devise"), largeur: 8 },
    { titre: t("dons.type"), largeur: 12 },
    { titre: t("dons.donateur"), largeur: 24 },
  ]);
  feuille.getColumn(5).numFmt = FORMAT_MONTANT;
  for (const l of lignes) {
    feuille.addRow([
      l.donated_on,
      l.service_title ?? "",
      l.category_name,
      l.method_name,
      l.amount_cents / 100,
      l.currency,
      l.is_named ? t("dons.nominatif") : t("dons.quete"),
      l.donor_name ?? "",
    ]);
  }

  // Les totaux par catégorie et devise, additionnés en cents (exacts), puis affichés
  const totaux = new Map<
    string,
    { categorie: string; devise: string; cents: number; nombre: number }
  >();
  for (const l of lignes) {
    const cle = `${l.category_name}\u0000${l.currency}`;
    const total = totaux.get(cle) ?? {
      categorie: l.category_name,
      devise: l.currency,
      cents: 0,
      nombre: 0,
    };
    total.cents += l.amount_cents;
    total.nombre += 1;
    totaux.set(cle, total);
  }
  const resume = classeur.addWorksheet(t("dons.totaux"));
  enTete(resume, [
    { titre: t("dons.categorie"), largeur: 18 },
    { titre: t("dons.nombre"), largeur: 10 },
    { titre: t("dons.montant"), largeur: 14 },
    { titre: t("dons.devise"), largeur: 8 },
  ]);
  resume.getColumn(3).numFmt = FORMAT_MONTANT;
  for (const total of totaux.values()) {
    resume.addRow([total.categorie, total.nombre, total.cents / 100, total.devise]);
  }
  return Buffer.from(await classeur.xlsx.writeBuffer());
}
