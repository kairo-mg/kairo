import type { Database } from "@kairo/db";

// V06-18 · Le texte d'une notification poussée, construit dans la langue de l'église au moment de l'envoi (la base ne
// garde que la source). Les mêmes phrases que le centre de notifications (fidele.notifications) : la personne retrouve
// dans l'application exactement ce que son téléphone lui a montré. Toucher la notification ouvre la bonne page.
// Jamais de donnée sensible dans le texte : un avis d'accès dit qui et quoi, jamais le contenu d'une note ou d'un don.
export type LignePush = Database["public"]["Functions"]["claim_push_deliveries"]["Returns"][number];

export type ContenuPush = {
  title: string;
  body: string;
  url: string;
  // Une notification du même sujet remplace la précédente sur le téléphone, au lieu de s'empiler
  tag: string;
};

type Traduire = {
  (cle: string, valeurs?: Record<string, string | number>): string;
};
type Formater = {
  list: (valeurs: string[]) => string;
  jour: (date: string) => string;
};

export function contenuPush(ligne: LignePush, t: Traduire, format: Formater): ContenuPush {
  const nom = ligne.notice_subject ?? "";
  const base = { title: ligne.church_name, tag: `kairo-${ligne.notification_id}` };
  switch (ligne.kind) {
    case "message":
      return {
        ...base,
        body: t("pousse.message", { titre: ligne.message_title ?? "" }),
        url: `/messages/${ligne.message_id ?? ""}`,
      };
    case "live":
      return {
        ...base,
        body: t("direct", { plateformes: format.list(ligne.live_platforms ?? []) }),
        url: "/direct",
        tag: "kairo-direct",
      };
    case "birthday":
      return {
        ...base,
        body: t("anniversaire", {
          prenom: ligne.first_name ?? "",
          nom: ligne.last_name ?? "",
          jour: format.jour(ligne.birthday_on ?? ""),
        }),
        url: "/notifications",
      };
    case "absence_alert":
      return {
        ...base,
        body: t("absence", {
          prenom: ligne.first_name ?? "",
          nom: ligne.last_name ?? "",
          count: ligne.weeks_absent ?? 0,
        }),
        url: "/notifications",
      };
    case "access_notice":
      return {
        ...base,
        body: t(ligne.notice_action === "revoked" ? "avis.accesRetire" : "avis.accesAccorde", {
          nom,
          portee: ligne.notice_scope ?? "",
        }),
        url: "/notifications",
      };
    default:
      return {
        ...base,
        body: t("avis.roleAttribue", { nom, role: ligne.notice_role ?? "" }),
        url: "/notifications",
      };
  }
}
