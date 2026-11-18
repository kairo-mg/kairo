import { describe, expect, it } from "vitest";
import { lireStatutSupabase } from "./statut-supabase.mjs";

const json = JSON.stringify({
  API_URL: "http://127.0.0.1:54321",
  PUBLISHABLE_KEY: "sb_publishable_x",
});

describe("lireStatutSupabase", () => {
  it("lit un JSON seul", () => {
    expect(lireStatutSupabase(json)).toEqual({
      url: "http://127.0.0.1:54321",
      cle: "sb_publishable_x",
    });
  });

  it("ignore le bruit avant et après le JSON", () => {
    const sortie = `Stopped services: [supabase_imgproxy_kairo]\nA new version is available {v3}\n${json}\n`;
    expect(lireStatutSupabase(sortie)).toEqual({
      url: "http://127.0.0.1:54321",
      cle: "sb_publishable_x",
    });
  });

  it("trouve le JSON quand le bruit contient des accolades avant et après", () => {
    const sortie = `{avertissement}\n${json}\n{fin}`;
    expect(lireStatutSupabase(sortie)).toEqual({
      url: "http://127.0.0.1:54321",
      cle: "sb_publishable_x",
    });
  });

  it("refuse le tableau lisible par un humain, sans recopier la sortie", () => {
    const tableau = "API URL: http://127.0.0.1:54321\nPublishable key: sb_publishable_SECRET\n";
    const lu = lireStatutSupabase(tableau);
    expect(lu).toHaveProperty("erreur");
    expect(JSON.stringify(lu)).not.toContain("SECRET");
  });

  it("signale un JSON sans les champs attendus, sans recopier les valeurs", () => {
    const lu = lireStatutSupabase('{"DB_URL":"postgresql://postgres:motdepasse@x/y"}');
    expect(lu).toEqual({
      erreur: "JSON lu, mais API_URL ou PUBLISHABLE_KEY absent (champs : DB_URL)",
    });
    expect(JSON.stringify(lu)).not.toContain("motdepasse");
  });

  it("refuse une sortie vide", () => {
    expect(lireStatutSupabase("")).toHaveProperty("erreur");
  });
});

describe("lireStatutSupabase : Mailpit (V02-09)", () => {
  it("lit l'adresse de Mailpit quand elle est là", () => {
    const sortie = JSON.stringify({
      API_URL: "http://127.0.0.1:54321",
      PUBLISHABLE_KEY: "sb_publishable_x",
      MAILPIT_URL: "http://127.0.0.1:54324",
    });
    expect(lireStatutSupabase(sortie)).toEqual({
      url: "http://127.0.0.1:54321",
      cle: "sb_publishable_x",
      mailpit: "http://127.0.0.1:54324",
    });
  });
});
