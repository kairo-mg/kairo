import { z } from "zod";

// Lot 28 · 0.7.0 · Les dons (cahier 4.8). L'argent est en CENTS ENTIERS, jamais en nombre à virgule :
// 0.1 + 0.2 = 0.30000000000000004 en JavaScript. La saisie « 1 234,56 » devient 123456 ; l'affichage passe par
// Intl.NumberFormat (devise de l'église). La base revérifie tout (montant, catégorie, mode, date, droits).

// V07-01 · Une catégorie de dons ou un mode de paiement (ajout, ou renommage avec son id)
export const donationOptionSchema = z.object({
  kind: z.enum(["category", "method"]),
  nom: z.string().trim().min(1).max(60),
  position: z.coerce.number().int().min(0).max(999).default(0),
  id: z.uuid().optional(),
});
export const donationOptionArchiveSchema = z.object({
  kind: z.enum(["category", "method"]),
  id: z.uuid(),
});

// Le plus grand don accepté : 1 000 000,00 (la base a la même limite)
export const MONTANT_MAX_CENTS = 100_000_000;

// « 1 234,56 », « 1234.56 », « 50 », « 50,5 » → cents. null si la saisie n'est pas un montant positif valide
// (jamais d'arrondi silencieux : plus de deux décimales est refusé).
export function centsDepuisSaisie(saisie: string): number | null {
  const propre = saisie.replace(/[\s  $]/g, "").replace(",", ".");
  const correspondance = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(propre);
  if (correspondance === null) return null;
  const entiers = Number(correspondance[1]);
  const decimales = Number((correspondance[2] ?? "").padEnd(2, "0"));
  const cents = entiers * 100 + decimales;
  return cents >= 1 && cents <= MONTANT_MAX_CENTS ? cents : null;
}

// L'affichage d'un montant dans la langue et la devise de l'église (« 1 234,56 $ » en français canadien)
export function formaterMontant(cents: number, devise: string, locale = "fr-CA"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: devise }).format(cents / 100);
}

// Additionner des montants : des entiers, donc exact
export function totalCents(montants: readonly number[]): number {
  return montants.reduce((total, m) => total + m, 0);
}

// V07-04 · Un montant saisi (« 1 234,56 ») devenu cents, ou refusé
const montantSchema = z.string().transform((v, ctx) => {
  const cents = centsDepuisSaisie(v);
  if (cents === null) {
    ctx.addIssue({ code: "custom", message: "montant" });
    return z.NEVER;
  }
  return cents;
});

// Les quêtes d'un culte : un mode, et un montant par catégorie (les cases vides sont ignorées, au moins une remplie)
export const quetesSchema = z.object({
  serviceId: z.uuid(),
  methodId: z.uuid(),
  lignes: z
    .array(z.object({ categoryId: z.uuid(), montant: montantSchema }))
    .min(1)
    .max(30)
    .refine((l) => new Set(l.map((x) => x.categoryId)).size === l.length),
});

// Un don nominatif
export const donNominatifSchema = z.object({
  personId: z.uuid(),
  categoryId: z.uuid(),
  methodId: z.uuid(),
  montant: montantSchema,
  date: z.iso.date(),
});
export const donIdSchema = z.uuid();

// Lot H2 · Corriger un don : catégorie, mode, montant, date (le culte et le donateur ne changent pas)
export const donCorrectionSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  methodId: z.uuid(),
  montant: montantSchema,
  date: z.iso.date(),
});

// V07-09 · La période d'un export ou du registre : deux dates, dans l'ordre, un an (366 jours) au plus
export const periodeSchema = z
  .object({ du: z.iso.date(), au: z.iso.date() })
  .refine((p) => p.du <= p.au)
  .refine((p) => (Date.parse(p.au) - Date.parse(p.du)) / 86_400_000 <= 366);
