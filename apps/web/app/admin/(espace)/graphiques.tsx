import { abscisse, maximumRond, ordonnee, segments, type Cadre } from "@kairo/core";

// Lot 31 · V07-06 · Les graphiques du tableau de bord, en SVG dessiné par le serveur (aucune bibliothèque, règle 20).
// Les couleurs viennent du thème par les classes (stroke-primary, fill-primary/…, text-muted-foreground : règle 10) ;
// les nombres de l'attribut viewBox sont des coordonnées de dessin, pas des tailles d'interface. Chaque graphique a un
// nom accessible (role="img") ET un tableau des mêmes données pour les lecteurs d'écran (sr-only) : un graphique n'est
// jamais la seule façon de lire un chiffre.

const COTE = 60;
const CADRE: Required<Cadre> = { largeur: 640, hauteur: 220, marge: 28, margeCote: COTE };
// Dans une carte d'un tiers de la largeur : un dessin plus étroit, pour que les textes gardent leur taille
const CADRE_COMPACT: Required<Cadre> = { largeur: 340, hauteur: 220, marge: 28, margeCote: 44 };
// Trois graduations : 0, la moitié, le maximum (lisibles même avec de petits nombres)
const NIVEAUX = [0, 0.5, 1] as const;

type Point = { libelle: string; valeur: number | null; precedent: number | null };

function Grille({
  maximum,
  format,
  cadre = CADRE,
}: {
  maximum: number;
  format: (v: number) => string;
  cadre?: Required<Cadre>;
}) {
  return (
    <g className="text-muted-foreground">
      {NIVEAUX.map((n) => {
        const y = ordonnee(maximum * n, maximum, cadre);
        return (
          <g key={n}>
            <line
              x1={cadre.margeCote}
              x2={cadre.largeur - cadre.margeCote}
              y1={y}
              y2={y}
              className="stroke-border"
              strokeWidth={1}
            />
            <text
              x={cadre.margeCote - 6}
              y={y + 4}
              textAnchor="end"
              className="fill-current text-meta"
            >
              {format(maximum * n)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Abscisses({ points }: { points: Point[] }) {
  return (
    <g className="text-muted-foreground">
      {points.map((p, i) =>
        // Une étiquette sur trois, et la dernière : lisible sur une tablette
        i % 3 === 0 || i === points.length - 1 ? (
          <text
            key={p.libelle}
            x={abscisse(i, points.length, CADRE)}
            y={CADRE.hauteur - 6}
            textAnchor="middle"
            className="fill-current text-meta"
          >
            {p.libelle}
          </text>
        ) : null,
      )}
    </g>
  );
}

function TableauAccessible({
  titre,
  colonnes,
  points,
  format,
}: {
  titre: string;
  colonnes: [string, string, string];
  points: Point[];
  format: (v: number) => string;
}) {
  return (
    <table className="sr-only">
      <caption>{titre}</caption>
      <thead>
        <tr>
          {colonnes.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {points.map((p) => (
          <tr key={p.libelle}>
            <th scope="row">{p.libelle}</th>
            <td>{p.valeur === null ? "" : format(p.valeur)}</td>
            <td>{p.precedent === null ? "" : format(p.precedent)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Une ligne (cette année) et une ligne pointillée (l'an passé) ; une valeur absente coupe la ligne
export function GraphiqueLignes({
  titre,
  description,
  colonnes,
  points,
  format,
}: {
  titre: string;
  description: string;
  colonnes: [string, string, string];
  points: Point[];
  format: (v: number) => string;
}) {
  const maximum = maximumRond(points.flatMap((p) => [p.valeur, p.precedent]));
  const actuel = segments(
    points.map((p) => p.valeur),
    maximum,
    CADRE,
  );
  const passe = segments(
    points.map((p) => p.precedent),
    maximum,
    CADRE,
  );
  const bas = ordonnee(0, maximum, CADRE);
  // Un aplat léger sous chaque trait, du premier au dernier point (planche)
  const aplat = (trait: string) => {
    const x = (point: string | undefined) => (point ?? "0,0").split(",")[0];
    const sommets = trait.split(" ");
    return `${x(sommets[0])},${bas} ${trait} ${x(sommets.at(-1))},${bas}`;
  };
  const dernier = points.findLastIndex((p) => p.valeur !== null);
  const valeurDernier = points[dernier]?.valeur ?? null;
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${CADRE.largeur} ${CADRE.hauteur}`}
        role="img"
        aria-label={description}
        className="h-auto w-full"
      >
        <Grille maximum={maximum} format={format} />
        {actuel.map((trait) => (
          <polygon key={`aplat-${trait}`} points={aplat(trait)} className="fill-primary/10" />
        ))}
        {passe.map((trait) => (
          <polyline
            key={`passe-${trait}`}
            points={trait}
            fill="none"
            strokeWidth={2}
            strokeDasharray="5 5"
            className="stroke-muted-foreground"
          />
        ))}
        {actuel.map((trait) => (
          <polyline
            key={`actuel-${trait}`}
            points={trait}
            fill="none"
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="stroke-primary"
          />
        ))}
        {points.map((p, i) =>
          p.valeur === null ? null : (
            <circle
              key={p.libelle}
              cx={abscisse(i, points.length, CADRE)}
              cy={ordonnee(p.valeur, maximum, CADRE)}
              r={3.5}
              className="fill-primary"
            />
          ),
        )}
        {valeurDernier !== null && (
          <text
            x={abscisse(dernier, points.length, CADRE)}
            y={ordonnee(valeurDernier, maximum, CADRE) - 10}
            textAnchor="middle"
            className="fill-foreground text-meta font-bold"
          >
            {format(valeurDernier)}
          </text>
        )}
        <Abscisses points={points} />
      </svg>
      <TableauAccessible titre={titre} colonnes={colonnes} points={points} format={format} />
    </figure>
  );
}

// Des barres (cette année) et un trait horizontal par mois (l'an passé)
export function GraphiqueBarres({
  titre,
  description,
  colonnes,
  points,
  format,
  compact = false,
}: {
  titre: string;
  description: string;
  colonnes: [string, string, string];
  points: Point[];
  format: (v: number) => string;
  compact?: boolean;
}) {
  const cadre = compact ? CADRE_COMPACT : CADRE;
  const maximum = maximumRond(points.flatMap((p) => [p.valeur, p.precedent]));
  const pas = (cadre.largeur - 2 * cadre.margeCote) / Math.max(points.length, 1);
  const largeurBarre = pas * 0.6;
  const bas = ordonnee(0, maximum, cadre);
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${cadre.largeur} ${cadre.hauteur}`}
        role="img"
        aria-label={description}
        className="h-auto w-full"
      >
        <Grille maximum={maximum} format={format} cadre={cadre} />
        {points.map((p, i) => {
          const centre = cadre.margeCote + pas * i + pas / 2;
          const haut = ordonnee(p.valeur ?? 0, maximum, cadre);
          return (
            <g key={p.libelle}>
              <rect
                x={centre - largeurBarre / 2}
                y={haut}
                width={largeurBarre}
                height={Math.max(0, bas - haut)}
                rx={3}
                className="fill-primary"
              />
              {p.precedent !== null && p.precedent > 0 && (
                <line
                  x1={centre - largeurBarre / 2 - 2}
                  x2={centre + largeurBarre / 2 + 2}
                  y1={ordonnee(p.precedent, maximum, cadre)}
                  y2={ordonnee(p.precedent, maximum, cadre)}
                  strokeWidth={2}
                  className="stroke-muted-foreground"
                />
              )}
            </g>
          );
        })}
        <g className="text-muted-foreground">
          {points.map((p, i) =>
            i % 3 === 0 || i === points.length - 1 ? (
              <text
                key={p.libelle}
                x={cadre.margeCote + pas * i + pas / 2}
                y={cadre.hauteur - 6}
                textAnchor="middle"
                className="fill-current text-meta"
              >
                {p.libelle}
              </text>
            ) : null,
          )}
        </g>
      </svg>
      <TableauAccessible titre={titre} colonnes={colonnes} points={points} format={format} />
    </figure>
  );
}

export type { Point };
