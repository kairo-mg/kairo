import { z } from "zod";

// La région d'une cellule (kairo.cells.region) : « ca-central », « eu-west »... Minuscules, chiffres et tirets.
// La même règle est dans la base (contrainte de kairo.cells). Une région n'est pas un secret : c'est le nom d'une
// zone, jamais une adresse ni une clé.
export const regionSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
