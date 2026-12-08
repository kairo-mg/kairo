import { z } from "zod";

// V07-11 · Démarrage de l'église : ce que rend church_onboarding (des nombres, jamais un nom), lu par Zod (règle 4),
// puis la liste des étapes de la planche v1.6, chacune faite ou à faire, avec l'écran où elle se règle.
const nombre = z.number().int().nonnegative();
export const demarrageSchema = z.object({
  branding: z.boolean(),
  schedules: nombre,
  // null : module Dons inactif, l'étape ne paraît pas
  donation_categories: nombre.nullable(),
  tribes: nombre,
  departments: nombre,
  invitations: z.object({ total: nombre, activated: nombre }),
  qr_checkins: nombre,
  training: z.object({ opened: z.boolean(), team: nombre }),
  attendances: nombre,
});
export type Demarrage = z.infer<typeof demarrageSchema>;

export type CleEtapeDemarrage =
  "identite" | "cultes" | "dons" | "groupes" | "responsables" | "qr" | "formation" | "premierCulte";
export type ActionDemarrage = "ouvrir" | "inviter" | "relancer" | "qr" | "formation" | "pointer";
export type EtapeDemarrage = {
  cle: CleEtapeDemarrage;
  fait: boolean;
  /** Les nombres du détail (« 3 tribus, 5 départements ») */
  valeurs: Record<string, number>;
  /** L'écran où l'étape se règle ; null si elle ne se règle pas dans l'église (le logo vient de Kaïro) */
  action: { href: string; cle: ActionDemarrage } | null;
};

export function etapesDemarrage(e: Demarrage): EtapeDemarrage[] {
  const etapes: EtapeDemarrage[] = [
    { cle: "identite", fait: e.branding, valeurs: {}, action: null },
    {
      cle: "cultes",
      fait: e.schedules > 0,
      valeurs: { n: e.schedules },
      action: { href: "/admin/cultes", cle: "ouvrir" },
    },
  ];
  if (e.donation_categories !== null)
    etapes.push({
      cle: "dons",
      fait: e.donation_categories > 0,
      valeurs: { n: e.donation_categories },
      action: { href: "/admin/dons", cle: "ouvrir" },
    });
  etapes.push(
    {
      cle: "groupes",
      fait: e.tribes > 0 && e.departments > 0,
      valeurs: { tribus: e.tribes, departements: e.departments },
      action: { href: "/admin/structures", cle: "ouvrir" },
    },
    {
      // Toutes les personnes invitées ont activé leur compte (et au moins une a été invitée)
      cle: "responsables",
      fait: e.invitations.total > 0 && e.invitations.activated === e.invitations.total,
      valeurs: { actives: e.invitations.activated, total: e.invitations.total },
      // Personne d'invité encore : « Inviter un responsable » ; sinon « Relancer les invitations »
      action: {
        href: "/admin/invitations",
        cle: e.invitations.total === 0 ? "inviter" : "relancer",
      },
    },
    {
      cle: "qr",
      fait: e.qr_checkins > 0,
      valeurs: { n: e.qr_checkins },
      action: { href: "/admin/qr", cle: "qr" },
    },
    {
      // L'église de formation ouverte ET au moins une personne de plus que le super admin qui l'a ouverte
      cle: "formation",
      fait: e.training.opened && e.training.team >= 2,
      valeurs: { equipe: Math.max(e.training.team - 1, 0), ouverte: e.training.opened ? 1 : 0 },
      action: { href: "/admin/parametres#parametres-formation", cle: "formation" },
    },
    {
      cle: "premierCulte",
      fait: e.attendances > 0,
      valeurs: { n: e.attendances },
      action: { href: "/admin/pointage", cle: "pointer" },
    },
  );
  return etapes;
}
