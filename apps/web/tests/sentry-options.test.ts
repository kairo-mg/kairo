import { describe, expect, it, vi } from "vitest";
import { scrubBreadcrumb, scrubEvent } from "@kairo/core";
import { sentryOptions, verifierDsn } from "../lib/sentry-options";

const DSN_EUROPE = "https://cle0123456789@o123456.ingest.de.sentry.io/456789";

describe("verifierDsn : la région est dans l'adresse", () => {
  it("accepte un DSN de la région Europe", () => {
    expect(verifierDsn(DSN_EUROPE)).toEqual({ ok: true });
  });

  it.each(["http://cle@localhost:9/1", "http://cle@127.0.0.1:9/1", "https://cle@localhost/1"])(
    "accepte une adresse locale (aucune donnée ne sort) : %s",
    (dsn) => {
      expect(verifierDsn(dsn)).toEqual({ ok: true });
    },
  );

  it.each([
    ["région États-Unis", "https://cle@o1.ingest.us.sentry.io/2", "region"],
    ["ancienne adresse mondiale", "https://cle@o1.ingest.sentry.io/2", "region"],
    ["autre domaine", "https://cle@sentry.exemple.com/2", "region"],
    ["domaine qui imite l'Europe", "https://cle@o1.ingest.de.sentry.io.evil.com/2", "region"],
    ["sans le point devant", "https://cle@ingest.de.sentry.io.exemple.com/2", "region"],
    ["http hors localhost", "http://cle@o1.ingest.de.sentry.io/2", "protocole"],
    ["autre protocole", "ftp://cle@o1.ingest.de.sentry.io/2", "protocole"],
    ["illisible", "pas une adresse", "illisible"],
  ])("refuse : %s", (_cas, dsn, raison) => {
    expect(verifierDsn(dsn)).toEqual({ ok: false, raison });
  });

  it.each([undefined, "", "   ", 42, null])("%s : absent", (dsn) => {
    expect(verifierDsn(dsn)).toEqual({ ok: false, raison: "absent" });
  });
});

describe("sentryOptions", () => {
  it("sans DSN : éteint, et sans aucun bruit", () => {
    const avertir = vi.fn();
    expect(sentryOptions({ NODE_ENV: "development" }, avertir)).toBeNull();
    expect(avertir).not.toHaveBeenCalled();
  });

  it("DSN d'une autre région : éteint, signalé, et le DSN n'est JAMAIS écrit dans le journal", () => {
    const avertir = vi.fn();
    const dsn = "https://CLE-SECRETE-PUBLIQUE@o1.ingest.us.sentry.io/2";
    expect(sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: dsn }, avertir)).toBeNull();
    expect(avertir).toHaveBeenCalledOnce();
    const ligne = avertir.mock.calls[0]?.[0] as string;
    expect(JSON.parse(ligne)).toEqual({ evenement: "sentry.dsn_refuse", raison: "region" });
    expect(ligne).not.toContain("CLE-SECRETE");
    expect(ligne).not.toContain("sentry.io");
  });

  const options = sentryOptions({
    NEXT_PUBLIC_SENTRY_DSN: DSN_EUROPE,
    VERCEL_ENV: "preview",
    NODE_ENV: "production",
  });

  it("règle 1 : aucune donnée par défaut, pas de performance, pas de session enregistrée", () => {
    expect(options).toMatchObject({ dsn: DSN_EUROPE, sendDefaultPii: false, tracesSampleRate: 0 });
    for (const interdit of [
      "replaysSessionSampleRate",
      "replaysOnErrorSampleRate",
      "enableLogs",
      "tracesSampler",
    ]) {
      expect(options).not.toHaveProperty(interdit);
    }
  });

  it("branche la réduction des données sur chaque événement et chaque pas du fil d'Ariane", () => {
    expect(options?.beforeSend).toBe(scrubEvent);
    expect(options?.beforeBreadcrumb).toBe(scrubBreadcrumb);
  });

  it("l'environnement est celui de Vercel, sinon NODE_ENV", () => {
    expect(options?.environment).toBe("preview");
    expect(
      sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: DSN_EUROPE, NODE_ENV: "production" })?.environment,
    ).toBe("production");
  });
});
