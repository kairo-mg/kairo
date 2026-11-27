import { z } from "zod";

export const serviceIdSchema = z.uuid();
// Lot D4 · Un toucher sur une carte de la borne d'accueil : le culte et la personne pointée
export const pointageBorneSchema = z.object({ serviceId: z.uuid(), personId: z.uuid() });
const optionalId = z.preprocess(
  (value) => (value === "" || value == null ? undefined : value),
  z.uuid().optional(),
);
export const serviceTypeSchema = z.object({
  id: optionalId,
  name: z.string().trim().min(1).max(80),
});
export const serviceArchiveSchema = z.object({ id: z.uuid(), series: z.boolean().default(false) });
export const serviceSchema = z
  .object({
    id: optionalId,
    typeId: z.uuid(),
    title: z.string().trim().min(1).max(160),
    localStart: z.iso.datetime({ local: true }),
    duration: z.coerce.number().int().min(1).max(1440),
    audience: z.enum(["church", "tribe", "department"]),
    audienceId: optionalId,
    location: z.string().trim().max(200),
    recurrence: z.enum(["none", "weekly", "monthly"]),
  })
  .refine(
    (value) =>
      value.audience === "church" ? value.audienceId === undefined : value.audienceId !== undefined,
    { path: ["audienceId"] },
  );

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
// On manipule ici des dates civiles : UTC sert uniquement à éviter le fuseau du navigateur.
// La conversion vers l'instant réel appartient à PostgreSQL et au fuseau de l'église.
export function recurrenceRule(
  localStart: string,
  recurrence: "none" | "weekly" | "monthly",
): string | null {
  const date = new Date(`${localStart}Z`);
  if (!Number.isFinite(date.getTime())) throw new Error("Date locale invalide");
  if (recurrence === "none") return null;
  return recurrence === "weekly"
    ? `FREQ=WEEKLY;BYDAY=${DAYS[date.getUTCDay()]}`
    : `FREQ=MONTHLY;BYMONTHDAY=${date.getUTCDate()}`;
}

export function occurrenceDates(
  localStart: string,
  recurrence: "none" | "weekly" | "monthly",
): string[] {
  const start = new Date(`${localStart}Z`);
  if (!Number.isFinite(start.getTime())) throw new Error("Date locale invalide");
  if (recurrence === "none") return [localStart];
  const results: string[] = [];
  for (let day = 0; day < 56; day++) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + day);
    if (recurrence === "weekly" ? day % 7 === 0 : date.getUTCDate() === start.getUTCDate())
      results.push(date.toISOString().slice(0, 19));
  }
  return results;
}
