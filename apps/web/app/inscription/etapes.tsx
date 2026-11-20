import { cn } from "@kairo/ui/lib/utils";

// L'indicateur d'étapes de la planche (« steps ») : un trait par étape, coloré jusqu'à l'étape en cours.
// Au pilote, trois étapes : bienvenue, votre fiche, vos données (« Votre foyer » arrive avec V03-05).
export function Etapes({ n, libelle, total = 3 }: { n: number; libelle: string; total?: number }) {
  return (
    <div role="img" aria-label={libelle} className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={cn("h-1 w-6 rounded-full", i < n ? "bg-primary" : "bg-muted")} />
      ))}
    </div>
  );
}
