import { describe, expect, it } from "vitest";
import { politiqueDeContenu } from "../lib/csp";

// Lot R7 · La politique de sécurité du contenu : ce site, la base, Sentry en Europe, et rien d'autre.
function directives(politique: string) {
  return new Map(
    politique.split("; ").map((d) => {
      const [nom, ...sources] = d.split(" ");
      return [nom!, sources] as const;
    }),
  );
}

describe("politiqueDeContenu", () => {
  it("production : aucun script d'un autre site, aucun cadre, aucun plug-in", () => {
    const d = directives(
      politiqueDeContenu({
        NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
        NODE_ENV: "production",
      }),
    );
    expect(d.get("default-src")).toEqual(["'self'"]);
    expect(d.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d.get("frame-ancestors")).toEqual(["'none'"]);
    expect(d.get("frame-src")).toEqual(["'none'"]);
    expect(d.get("object-src")).toEqual(["'none'"]);
    expect(d.get("base-uri")).toEqual(["'self'"]);
    expect(d.get("form-action")).toEqual(["'self'"]);
    expect(d.get("connect-src")).toEqual([
      "'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      "https://abcdefgh.supabase.co",
      "wss://abcdefgh.supabase.co",
      "https://*.ingest.de.sentry.io",
    ]);
  });

  it("base locale : son adresse http et son temps réel ws, et 'unsafe-eval' en développement seulement", () => {
    const d = directives(
      politiqueDeContenu({
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NODE_ENV: "development",
      }),
    );
    expect(d.get("connect-src")).toContain("http://127.0.0.1:54321");
    expect(d.get("connect-src")).toContain("ws://127.0.0.1:54321");
    expect(d.get("img-src")).toContain("http://127.0.0.1:54321");
    expect(d.get("script-src")).toContain("'unsafe-eval'");
  });

  it("une adresse de base absente ou illisible n'ajoute rien", () => {
    for (const url of [undefined, "", "pas une adresse", "javascript:alert(1)"]) {
      const d = directives(politiqueDeContenu({ NEXT_PUBLIC_SUPABASE_URL: url }));
      expect(d.get("connect-src"), String(url)).toEqual([
        "'self'",
        "https://*.supabase.co",
        "wss://*.supabase.co",
        "https://*.ingest.de.sentry.io",
      ]);
    }
  });

  it("aucune source « * » seule, ni 'unsafe-eval' hors développement", () => {
    const politique = politiqueDeContenu({ NODE_ENV: "production" });
    expect(politique.split(/[ ;]+/)).not.toContain("*");
    expect(politique).not.toContain("'unsafe-eval'");
  });
});
