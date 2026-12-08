"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import type { Database } from "@kairo/db";
import {
  grantSensitiveAccess,
  revokeSensitiveAccess,
  resendSensitiveAccessNotice,
  type SensitiveChangeResult,
} from "./actions";
type Status =
  | "unchanged"
  | "saved"
  | "noticeFailed"
  | "noticeSent"
  | Extract<SensitiveChangeResult, { ok: false }>["error"];
const sourceKeys: Record<
  string,
  | "sources.principal"
  | "sources.tribe"
  | "sources.author"
  | "sources.treasurer"
  | "sources.delegation"
> = {
  principal: "sources.principal",
  tribe: "sources.tribe",
  author: "sources.author",
  treasurer: "sources.treasurer",
  delegation: "sources.delegation",
};
type Candidate = Database["public"]["Functions"]["sensitive_access_candidates"]["Returns"][number];
type AccessRow = Database["public"]["Functions"]["sensitive_access_overview"]["Returns"][number];
export function SensitiveAccessManager({
  candidates,
  rows,
  timezone,
  asOf,
}: {
  candidates: Candidate[];
  rows: AccessRow[];
  timezone: string;
  asOf: number;
}) {
  const t = useTranslations("admin.sensitiveAccess"),
    format = useFormatter(),
    router = useRouter();
  const [pending, setPending] = useState(false),
    [status, setStatus] = useState<Status | null>(null);
  const [now, setNow] = useState(asOf);
  // L’expiration part de l’heure SQL pour ne pas dépendre de l’horloge du navigateur.
  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => setNow(asOf + Date.now() - startedAt), 1000);
    return () => window.clearInterval(timer);
  }, [asOf]);
  async function change(action: () => Promise<SensitiveChangeResult>) {
    setPending(true);
    setStatus(null);
    try {
      const result = await action();
      setStatus(
        result.ok
          ? result.unchanged
            ? "unchanged"
            : result.noticeSent
              ? "saved"
              : "noticeFailed"
          : result.error,
      );
      if (result.ok) router.refresh();
    } catch {
      setStatus("technical");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <section
        aria-labelledby="grant-title"
        className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5"
      >
        <h2 id="grant-title" className="text-title font-semibold">
          {t("grantTitle")}
        </h2>
        <p className="text-small text-muted-foreground">{t("grantHelp")}</p>
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget),
              expiry = String(data.get("expiry") ?? "");
            void change(() =>
              grantSensitiveAccess({
                membershipId: data.get("member"),
                scope: data.get("scope"),
                reason: data.get("reason"),
                ...(expiry ? { expiresAt: new Date(expiry).toISOString() } : {}),
              }),
            );
          }}
        >
          <label className="flex min-w-0 flex-col gap-2 text-small font-semibold">
            {t("person")}
            <select
              name="member"
              required
              disabled={pending}
              className="min-h-button min-w-0 rounded-field border border-input bg-background px-3 text-item focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("choose")}</option>
              {candidates.map((person) => (
                <option key={person.membership_id} value={person.membership_id}>
                  {person.first_name} {person.last_name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("scope")}
            <select
              name="scope"
              disabled={pending}
              className="min-h-button rounded-field border border-input bg-background px-3 text-item focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="pastoral_notes">{t("pastoralNotes")}</option>
              <option value="named_donations">{t("namedDonations")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("expiry")}
            <Input name="expiry" type="datetime-local" disabled={pending} />
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("reason")}
            <textarea
              name="reason"
              required
              minLength={3}
              maxLength={500}
              rows={3}
              disabled={pending}
              className="w-full rounded-field border border-input bg-background p-3 text-item outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <p className="text-small text-muted-foreground">{t("reasonHelp")}</p>
          <Button type="submit" disabled={pending}>
            {t(pending ? "saving" : "grant")}
          </Button>
        </form>
      </section>
      {status && (
        <p role={status === "saved" ? "status" : "alert"} className="text-item">
          {t(status)}
        </p>
      )}
      <section
        aria-labelledby="effective-title"
        className="flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5"
      >
        <h2 id="effective-title" className="text-title font-semibold">
          {t("effectiveTitle")}
        </h2>
        <p className="text-small text-muted-foreground">{t("roleHelp")}</p>
        <ul className="flex flex-col divide-y divide-border">
          {rows.map((row, index) => {
            const closed =
              row.revoked_at !== null ||
              (row.expires_at !== null && Date.parse(row.expires_at) <= now) ||
              !row.module_enabled ||
              !row.grantee_active;
            return (
              <li
                key={`${row.source}:${row.grant_id ?? row.membership_id}:${index}`}
                className="flex min-w-0 flex-col gap-2 py-3"
                aria-label={`${row.first_name} ${row.last_name}`}
              >
                <h3 className="break-words text-item font-semibold">
                  {row.first_name} {row.last_name}
                </h3>
                <p className="text-small">
                  {t(row.scope === "pastoral_notes" ? "pastoralNotes" : "namedDonations")}
                </p>
                <p className="text-small text-muted-foreground">
                  {t(sourceKeys[row.source] ?? "technical", { group: row.scope_detail ?? "" })}
                </p>
                {row.grant_id && (
                  <>
                    <p className="text-small">
                      {t(row.revoked_at ? "revoked" : closed ? "inactive" : "active")}
                    </p>
                    <p className="text-small">
                      {row.expires_at
                        ? t("expiresOn", {
                            date: format.dateTime(new Date(row.expires_at), {
                              dateStyle: "long",
                              timeStyle: "short",
                              timeZone: timezone,
                            }),
                          })
                        : t("noExpiry")}
                    </p>
                    <p className="break-words text-small">
                      {t("recordedReason", { reason: row.reason ?? "" })}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {!row.revoked_at && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={pending}
                          onClick={() => void change(() => revokeSensitiveAccess(row.grant_id))}
                        >
                          {t("revoke")}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                          setPending(true);
                          void resendSensitiveAccessNotice(row.grant_id)
                            .then((sent) => setStatus(sent ? "noticeSent" : "noticeFailed"))
                            .catch(() => setStatus("technical"))
                            .finally(() => setPending(false));
                        }}
                      >
                        {t("resend")}
                      </Button>
                    </div>
                  </>
                )}
                {!row.grant_id && (
                  <Link
                    prefetch={false}
                    className="flex min-h-button items-center font-semibold text-primary underline"
                    href="/admin/roles"
                  >
                    {t("manageRole")}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        {!rows.length && <p className="text-item">{t("empty")}</p>}
      </section>
    </div>
  );
}
