// Les pastilles d'appartenance (planche « fideles » et « statuts ») : une couleur par statut, la même partout dans
// l'administration. Jetons du thème seulement (règle 10).
export const PASTILLE_STATUT: Record<string, string> = {
  member: "bg-primary/10 text-brand-dark",
  assembly: "border border-brand-dark text-brand-dark",
  newcomer: "bg-warning/20 text-foreground",
  visitor: "border border-border text-foreground",
  child: "bg-surface-muted/40 text-foreground",
  transferred: "bg-surface-muted/40 text-foreground",
  left: "bg-surface-muted/40 text-foreground",
};
