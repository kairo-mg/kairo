import { z } from "zod";

// Lot 23 · L'agenda des fidèles (V06-14), le prochain programme (V06-15) et le fichier « Ajouter au calendrier ». Des
// fonctions pures, sans Next.js : les dates de la base sont en UTC (règle 7), l'affichage dans le fuseau de l'église.

export type Programme = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  audience: "church" | "tribe" | "department";
  audienceId: string | null;
};

// La date civile (AAAA-MM-JJ) d'un instant, dans un fuseau
export function dateCivile(instant: Date, timeZone: string): string {
  // en-CA écrit les dates au format AAAA-MM-JJ
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

// Ajouter des jours à une date civile (sans fuseau : midi UTC évite tout changement d'heure)
export function ajouterJours(date: string, jours: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

// Le nombre de jours civils entre deux dates civiles (le compte à rebours : 0 aujourd'hui, 1 demain…)
export function joursEntre(de: string, a: string): number {
  return Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

// Les filtres de l'agenda (planche « agenda ») : « Cultes » = les programmes de toute l'église
export const AGENDA_FILTERS = ["tout", "cultes", "tribu", "departements"] as const;
export type AgendaFilter = (typeof AGENDA_FILTERS)[number];

export function filtrerProgrammes<T extends Pick<Programme, "audience">>(
  programmes: T[],
  filtre: AgendaFilter,
): T[] {
  if (filtre === "cultes") return programmes.filter((p) => p.audience === "church");
  if (filtre === "tribu") return programmes.filter((p) => p.audience === "tribe");
  if (filtre === "departements") return programmes.filter((p) => p.audience === "department");
  return programmes;
}

// Les paramètres de l'adresse de l'agenda (?filtre=…&vue=…&jour=…&mois=…) : une valeur inconnue revient au défaut
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const agendaQuerySchema = z.object({
  filtre: z.enum(AGENDA_FILTERS).catch("tout"),
  vue: z.enum(["semaine", "mois"]).catch("semaine"),
  jour: z.string().regex(DATE).optional().catch(undefined),
  mois: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional()
    .catch(undefined),
});
export type AgendaQuery = z.infer<typeof agendaQuerySchema>;

// La liste de l'agenda : « Aujourd'hui », « Cette semaine » (les six jours suivants), puis un groupe par mois
export type GroupeAgenda<T> =
  | { type: "aujourdhui"; programmes: T[] }
  | { type: "semaine"; programmes: T[] }
  | { type: "mois"; mois: string; programmes: T[] };

export function regrouperProgrammes<T extends Pick<Programme, "startsAt">>(
  programmes: T[],
  aujourdhui: string,
  timeZone: string,
): GroupeAgenda<T>[] {
  const finSemaine = ajouterJours(aujourdhui, 6);
  const groupes: GroupeAgenda<T>[] = [];
  const tries = [...programmes].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const p of tries) {
    const jour = dateCivile(new Date(p.startsAt), timeZone);
    if (jour < aujourdhui) continue;
    const dernier = groupes.at(-1);
    if (jour === aujourdhui) {
      if (dernier?.type === "aujourdhui") dernier.programmes.push(p);
      else groupes.push({ type: "aujourdhui", programmes: [p] });
    } else if (jour <= finSemaine) {
      if (dernier?.type === "semaine") dernier.programmes.push(p);
      else groupes.push({ type: "semaine", programmes: [p] });
    } else {
      const mois = jour.slice(0, 7);
      if (dernier?.type === "mois" && dernier.mois === mois) dernier.programmes.push(p);
      else groupes.push({ type: "mois", mois, programmes: [p] });
    }
  }
  return groupes;
}

// Informations à jour pour tous les fidèles · Un programme FINI ne s'affiche plus, même s'il a eu lieu aujourd'hui : on
// regarde son heure de fin, pas son jour.
export function programmesNonFinis<T extends Pick<Programme, "endsAt">>(
  programmes: T[],
  maintenant: Date,
): T[] {
  const instant = maintenant.getTime();
  return programmes.filter((p) => Date.parse(p.endsAt) > instant);
}

// La prochaine heure de fin parmi des programmes (null s'il n'y en a pas, ou si toutes sont passées) : l'écran se met
// à jour à cet instant, pour qu'un programme qui se termine pendant que l'application est ouverte disparaisse.
export function prochaineFin(
  programmes: Pick<Programme, "endsAt">[],
  maintenant: Date,
): string | null {
  const instant = maintenant.getTime();
  let suivante: string | null = null;
  for (const { endsAt } of programmes) {
    const fin = Date.parse(endsAt);
    if (Number.isNaN(fin) || fin <= instant) continue;
    if (suivante === null || fin < Date.parse(suivante)) suivante = endsAt;
  }
  return suivante;
}

// La grille d'un mois (lundi d'abord) : null pour les cases hors du mois
export function grilleDuMois(mois: string): (string | null)[] {
  const [annee, m] = mois.split("-").map(Number) as [number, number];
  const premier = new Date(Date.UTC(annee, m - 1, 1));
  const decalage = (premier.getUTCDay() + 6) % 7;
  const jours = new Date(Date.UTC(annee, m, 0)).getUTCDate();
  const cases: (string | null)[] = Array.from({ length: decalage }, () => null);
  for (let j = 1; j <= jours; j++) cases.push(`${mois}-${String(j).padStart(2, "0")}`);
  while (cases.length % 7 !== 0) cases.push(null);
  return cases;
}

export function ajouterMois(mois: string, n: number): string {
  const [annee, m] = mois.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(annee, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

// ---------------------------------------------------------------------------
// « Ajouter au calendrier » : un fichier iCalendar (RFC 5545) d'un seul programme
// ---------------------------------------------------------------------------
function horodatageIcs(instant: Date): string {
  return instant
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

// Échapper un texte : barre oblique inverse, point-virgule, virgule, retour à la ligne
export function echapperIcs(texte: string): string {
  return texte
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

// La taille d'un caractère en UTF-8 (1 à 4 octets)
export function octetsUtf8(caractere: string): number {
  const point = caractere.codePointAt(0) ?? 0;
  return point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
}

// Plier une ligne à 75 octets (UTF-8), les suites commencent par une espace ; sans couper un caractère
export function plierLigneIcs(ligne: string): string {
  const morceaux: string[] = [];
  let courant = "";
  let taille = 0;
  for (const caractere of ligne) {
    const octets = octetsUtf8(caractere);
    const limite = morceaux.length === 0 ? 75 : 74;
    if (taille + octets > limite) {
      morceaux.push(courant);
      courant = "";
      taille = 0;
    }
    courant += caractere;
    taille += octets;
  }
  morceaux.push(courant);
  return morceaux.join("\r\n ");
}

export function programmeIcs(entree: {
  uid: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  description?: string;
  maintenant: Date;
}): string {
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kairo//Agenda//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${entree.uid}`,
    `DTSTAMP:${horodatageIcs(entree.maintenant)}`,
    `DTSTART:${horodatageIcs(new Date(entree.startsAt))}`,
    `DTEND:${horodatageIcs(new Date(entree.endsAt))}`,
    `SUMMARY:${echapperIcs(entree.title)}`,
    ...(entree.location.trim() ? [`LOCATION:${echapperIcs(entree.location)}`] : []),
    ...(entree.description ? [`DESCRIPTION:${echapperIcs(entree.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lignes.map(plierLigneIcs).join("\r\n") + "\r\n";
}
