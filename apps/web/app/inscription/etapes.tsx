import { cn } from "@kairo/ui/lib/utils";

// L'indicateur d'étapes de la planche (« steps ») : un trait par étape, coloré jusqu'à l'étape en cours.
// Quatre étapes : bienvenue, votre fiche, votre foyer (V03-05), vos données.
export function Etapes({ n, libelle, total = 4 }: { n: number; libelle: string; total?: number }) {
  return (
    <div role="img" aria-label={libelle} className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={cn("h-1 w-6 rounded-full", i < n ? "bg-primary" : "bg-muted")} />
      ))}
    </div>
  );
}
