// V03-13 · Le tableau « Rôles et permissions » de l'écran « Accès et modules » (planche v1.6), EN LECTURE : il dit ce
// que la base applique déjà (ou appliquera avec chaque module). Ce n'est pas un réglage : changer une case ici ne
// change aucun droit. Source : docs/guides/SECURITE-RLS.md (matrice) et décision 21.
// Une case : « oui » (avec une précision de périmètre), « non », « verrou » (donnée sensible, jamais ouvrable à ce rôle
// sans délégation du pasteur principal), « soi » (ses propres données), « sansObjet ».
export const PERMISSION_ROLES = [
  "pastor",
  "treasurer",
  "tribe_leader",
  "dept_leader",
  "welcome",
  "media",
  "member",
] as const;

export type PermissionCell =
  | { acces: "oui"; precision?: PermissionScope }
  | { acces: "non" }
  | { acces: "verrou" }
  | { acces: "soi"; precision: PermissionScope }
  | { acces: "sansObjet" };
export type PermissionScope =
  | "saTribu"
  | "sonDepartement"
  | "nomEtContact"
  | "saFiche"
  | "laSienne"
  | "lesSiens"
  | "touteEglise"
  | "principal";

const OUI: PermissionCell = { acces: "oui" };
const NON: PermissionCell = { acces: "non" };
const VERROU: PermissionCell = { acces: "verrou" };
const SANS: PermissionCell = { acces: "sansObjet" };
const oui = (precision: PermissionScope): PermissionCell => ({ acces: "oui", precision });
const soi = (precision: PermissionScope): PermissionCell => ({ acces: "soi", precision });

// Groupes et lignes, dans l'ordre de la planche ; une ligne = 7 cases, dans l'ordre de PERMISSION_ROLES
export const PERMISSION_MATRIX = [
  {
    groupe: "fiches",
    lignes: [
      {
        cle: "voirFiches",
        cases: [
          OUI,
          NON,
          oui("saTribu"),
          oui("sonDepartement"),
          oui("nomEtContact"),
          NON,
          soi("saFiche"),
        ],
      },
      { cle: "modifierFiches", cases: [OUI, NON, oui("saTribu"), NON, NON, NON, soi("saFiche")] },
    ],
  },
  {
    groupe: "suivi",
    lignes: [
      {
        cle: "lireNotes",
        cases: [oui("principal"), VERROU, oui("saTribu"), VERROU, VERROU, VERROU, VERROU],
      },
      { cle: "noterVisite", cases: [OUI, NON, oui("saTribu"), NON, NON, NON, SANS] },
    ],
  },
  {
    groupe: "presences",
    lignes: [{ cle: "pointer", cases: [OUI, NON, oui("saTribu"), NON, OUI, NON, soi("laSienne")] }],
  },
  {
    groupe: "dons",
    lignes: [
      { cle: "saisirDon", cases: [NON, OUI, VERROU, VERROU, VERROU, VERROU, VERROU] },
      {
        cle: "voirDonsNominatifs",
        cases: [NON, OUI, VERROU, VERROU, VERROU, VERROU, soi("lesSiens")],
      },
    ],
  },
  {
    groupe: "communication",
    lignes: [
      {
        cle: "envoyerAnnonce",
        cases: [oui("touteEglise"), NON, oui("saTribu"), oui("sonDepartement"), NON, NON, SANS],
      },
      { cle: "lancerDirect", cases: [OUI, NON, NON, NON, NON, OUI, SANS] },
      { cle: "gererAgenda", cases: [OUI, NON, NON, NON, NON, NON, SANS] },
    ],
  },
  {
    groupe: "administration",
    lignes: [{ cle: "gererGroupes", cases: [oui("principal"), NON, NON, NON, NON, NON, SANS] }],
  },
] as const satisfies readonly {
  groupe: string;
  lignes: readonly { cle: string; cases: readonly PermissionCell[] }[];
}[];
