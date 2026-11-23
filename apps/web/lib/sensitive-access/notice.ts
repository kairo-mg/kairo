import type { SessionClient } from "@kairo/db";
import { getTranslations } from "next-intl/server";
import { echapperHtml, sendEmail } from "../email";

// Le droit est déjà modifié et audité. Un échec d’avis ne doit jamais rétablir un droit révoqué.
export async function sendSensitiveAccessNotice(
  db: SessionClient,
  grantId: string,
  churchName: string,
  timezone: string,
): Promise<boolean> {
  try {
    const { data, error } = await db.rpc("sensitive_access_recipients", { p_grant: grantId });
    if (error || !data?.length) return false;
    const t = await getTranslations("admin.sensitiveAccess.mail");
    const recipients = new Map(data.map((row) => [row.email, row]));
    let sent = true;
    for (const row of recipients.values()) {
      const lines = [
        t("greeting", { name: row.first_name }),
        t(row.revoked ? "revoked" : "granted", {
          name: row.grantee_name,
          church: churchName,
          scope: t(row.scope === "pastoral_notes" ? "pastoralNotes" : "namedDonations"),
        }),
        row.expires_at
          ? t("expiry", {
              date: new Intl.DateTimeFormat("fr-CA", {
                timeZone: timezone,
                dateStyle: "long",
                timeStyle: "short",
              }).format(new Date(row.expires_at)),
            })
          : t("noExpiry"),
        t("advice"),
      ];
      try {
        await sendEmail({
          to: row.email,
          subject: t("subject", { church: churchName }),
          text: lines.join("\n\n"),
          html: lines.map((line) => `<p>${echapperHtml(line)}</p>`).join(""),
        });
      } catch {
        sent = false;
      }
    }
    return sent;
  } catch {
    return false;
  }
}
