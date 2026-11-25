import { z } from "zod";

// V08-13 · L'import des membres existants (cahier 9) : le fichier Excel de l'église, une ligne par personne. Ici, la
// lecture d'une ligne (colonnes reconnues par leur titre, en français ou en anglais), sa validation par Zod et le
// rapport de SIMULATION : ce qui serait importé, ce qui serait rejeté et pourquoi. Rien n'est écrit : l'import réel,
// avec l'accord des personnes demandé par l'église (cahier 14.1), arrive en 1.0.0 (V10-03).

export const IMPORT_MAX_LIGNES = 2000;

// Les colonnes reconnues : le titre de la colonne, sans accents ni casse ni espaces superflus
const COLONNES = {
  prenom: ["prenom", "first name", "firstname"],
  nom: ["nom", "nom de famille", "last name", "lastname"],
  courriel: ["courriel", "email", "e-mail", "adresse courriel", "mail"],
  telephone: ["telephone", "tel", "phone", "cellulaire"],
  naissance: ["date de naissance", "naissance", "birth date", "birthdate"],
  sexe: ["sexe", "genre", "sex", "gender"],
  statut: ["statut", "status"],
  tribu: ["tribu", "tribe"],
  arrivee: ["date d'arrivee", "arrivee", "membre depuis", "joined", "joined at"],
} as const;
export type ColonneImport = keyof typeof COLONNES;

export function normaliserTitre(titre: string): string {
  return titre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

// La colonne de chaque titre de l'en-tête (null : colonne ignorée)
export function reconnaitreColonnes(titres: readonly string[]): (ColonneImport | null)[] {
  return titres.map((titre) => {
    const n = normaliserTitre(titre);
    const trouve = (Object.keys(COLONNES) as ColonneImport[]).find((c) =>
      (COLONNES[c] as readonly string[]).includes(n),
    );
    return trouve ?? null;
  });
}

const STATUTS: Record<string, "visitor" | "newcomer" | "assembly" | "member" | "child"> = {
  membre: "member",
  member: "member",
  assemblee: "assembly",
  assembly: "assembly",
  "nouveau venu": "newcomer",
  "nouvelle venue": "newcomer",
  newcomer: "newcomer",
  visiteur: "visitor",
  visiteuse: "visitor",
  visitor: "visitor",
  enfant: "child",
  child: "child",
};
const SEXES: Record<string, "female" | "male"> = {
  f: "female",
  femme: "female",
  feminin: "female",
  female: "female",
  h: "male",
  m: "male",
  homme: "male",
  masculin: "male",
  male: "male",
};

// Une date Excel (objet Date), « 2026-03-14 », « 14/03/2026 » ou « 14-03-2026 » → « 2026-03-14 » ; null sinon
export function dateCivileImport(valeur: unknown): string | null {
  if (valeur instanceof Date && !Number.isNaN(valeur.getTime())) {
    return valeur.toISOString().slice(0, 10);
  }
  if (typeof valeur !== "string") return null;
  const v = valeur.trim();
  let a: number;
  let m: number;
  let j: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
  const fr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  if (iso) [a, m, j] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (fr) [j, m, a] = [Number(fr[1]), Number(fr[2]), Number(fr[3])];
  else return null;
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return d.toISOString().slice(0, 10);
}

const texte = (v: unknown) =>
  v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v).trim();
const optionnel = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (texte(v) === "" ? undefined : v), schema.optional());

// Une ligne validée (les raisons de rejet sont des codes, traduits par l'écran : règle 14)
export const ligneImportSchema = z
  .object({
    prenom: z.preprocess(texte, z.string().min(1, "prenom").max(100, "prenom")),
    nom: z.preprocess(texte, z.string().min(1, "nom").max(100, "nom")),
    courriel: optionnel(
      z.preprocess(
        (v) => texte(v).toLowerCase(),
        z.email({ message: "courriel" }).max(254, "courriel"),
      ),
    ),
    telephone: optionnel(
      z.preprocess(texte, z.string().regex(/^\+?[0-9 ().-]{7,20}$/, "telephone")),
    ),
    naissance: optionnel(
      z.preprocess(
        dateCivileImport,
        z.string({ message: "naissance" }).refine((d) => d >= "1900-01-01", "naissance"),
      ),
    ),
    sexe: optionnel(
      z.preprocess(
        (v) => SEXES[normaliserTitre(texte(v))] ?? "inconnu",
        z.enum(["female", "male"], { message: "sexe" }),
      ),
    ),
    statut: z.preprocess(
      (v) => (texte(v) === "" ? "assembly" : (STATUTS[normaliserTitre(texte(v))] ?? "inconnu")),
      z.enum(["visitor", "newcomer", "assembly", "member", "child"], { message: "statut" }),
    ),
    tribu: optionnel(z.preprocess(texte, z.string().max(80, "tribu"))),
    arrivee: optionnel(z.preprocess(dateCivileImport, z.string({ message: "arrivee" }))),
  })
  // Au moins un moyen de joindre la personne, sauf pour un enfant (rattaché à un foyer)
  .refine((l) => l.statut === "child" || l.courriel !== undefined || l.telephone !== undefined, {
    message: "contact",
    path: ["courriel"],
  });
export type LigneImport = z.infer<typeof ligneImportSchema>;

export type RapportImport = {
  total: number;
  valides: LigneImport[];
  rejetees: { ligne: number; raisons: string[] }[];
  parStatut: Record<LigneImport["statut"], number>;
  colonnesIgnorees: string[];
  colonnesManquantes: ColonneImport[];
};

// La simulation : chaque ligne (numérotée comme dans Excel, l'en-tête étant la ligne 1) est validée, puis les doublons
// sont repérés (même courriel ; même nom et même date de naissance), ainsi que les tribus inconnues de l'église et les
// courriels déjà inscrits dans la communauté.
export function simulerImport(
  titres: readonly string[],
  lignes: readonly unknown[][],
  contexte: { tribus: readonly string[]; courrielsExistants: readonly string[] },
): RapportImport {
  const colonnes = reconnaitreColonnes(titres);
  const colonnesIgnorees = titres.filter((_, i) => colonnes[i] === null && titres[i]?.trim());
  const colonnesManquantes = (["prenom", "nom"] as const).filter((c) => !colonnes.includes(c));
  const tribus = new Set(contexte.tribus.map(normaliserTitre));
  const existants = new Set(contexte.courrielsExistants.map((c) => c.toLowerCase()));
  const vus = new Map<string, number>();
  const rapport: RapportImport = {
    total: 0,
    valides: [],
    rejetees: [],
    parStatut: { visitor: 0, newcomer: 0, assembly: 0, member: 0, child: 0 },
    colonnesIgnorees,
    colonnesManquantes,
  };
  lignes.slice(0, IMPORT_MAX_LIGNES).forEach((cellules, index) => {
    const numero = index + 2;
    const brut: Record<string, unknown> = {};
    colonnes.forEach((c, i) => {
      if (c !== null) brut[c] = cellules[i];
    });
    // Une ligne entièrement vide est ignorée (fin de tableau)
    if (Object.values(brut).every((v) => texte(v) === "")) return;
    rapport.total += 1;
    const resultat = ligneImportSchema.safeParse(brut);
    if (!resultat.success) {
      const raisons = [...new Set(resultat.error.issues.map((i) => i.message))];
      rapport.rejetees.push({ ligne: numero, raisons });
      return;
    }
    const l = resultat.data;
    const raisons: string[] = [];
    if (l.tribu !== undefined && !tribus.has(normaliserTitre(l.tribu)))
      raisons.push("tribuInconnue");
    if (l.courriel !== undefined && existants.has(l.courriel)) raisons.push("dejaInscrit");
    const cles = [
      l.courriel ? `c:${l.courriel}` : null,
      l.naissance
        ? `n:${normaliserTitre(l.prenom)}|${normaliserTitre(l.nom)}|${l.naissance}`
        : null,
    ].filter((c): c is string => c !== null);
    const doublon = cles.map((c) => vus.get(c)).find((v) => v !== undefined);
    if (doublon !== undefined) raisons.push(`doublon:${doublon}`);
    if (raisons.length > 0) {
      rapport.rejetees.push({ ligne: numero, raisons });
      return;
    }
    cles.forEach((c) => vus.set(c, numero));
    rapport.valides.push(l);
    rapport.parStatut[l.statut] += 1;
  });
  return rapport;
}

// Le fichier déposé : un .xlsx non vide de 2 Mo au plus (2 000 lignes tiennent largement)
export const IMPORT_MAX_OCTETS = 2_000_000;
// (forme structurelle : le paquet core ne dépend pas des types du navigateur ; l'objet File de la requête y répond)
type FichierDepose = { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> };
export const fichierImportSchema = z
  .custom<FichierDepose>(
    (v) =>
      typeof v === "object" &&
      v !== null &&
      typeof (v as FichierDepose).name === "string" &&
      typeof (v as FichierDepose).size === "number" &&
      typeof (v as FichierDepose).arrayBuffer === "function",
  )
  .refine((f) => f.size > 0 && f.size <= IMPORT_MAX_OCTETS)
  .refine((f) => /\.xlsx$/i.test(f.name));
