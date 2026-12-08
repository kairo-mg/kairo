// Les pastilles d'appartenance (planche « fideles » et « statuts ») : une couleur par statut, la même partout dans
// l'administration. Jetons du thème seulement (règle 10).
export const PASTILLE_STATUT: Record<string, string> = {
  // Les couleurs de statutChip de la planche (lot V2) : membre en vert clair, assemblée bordée de vert, nouveau venu
  // doré, visiteur bordé de gris, enfant gris ; échelle de Tailwind pour les gris (règle 10), contraste > 4,5 : 1
  member: "bg-primary/10 text-brand-dark",
  assembly: "border border-primary bg-card text-brand-dark",
  newcomer: "bg-brand-secondary/15 text-yellow-800",
  visitor: "border border-gray-300 bg-card text-zinc-700",
  child: "bg-gray-100 text-zinc-700",
  transferred: "bg-gray-100 text-zinc-700",
  left: "bg-gray-100 text-zinc-700",
};
