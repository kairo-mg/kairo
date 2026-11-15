import { describe, expect, it } from "vitest";
import { estSousRessourceLocale, estUrlLocale } from "./hote-local.mjs";

describe("estUrlLocale", () => {
  it.each([
    "http://localhost:3000/",
    "http://localhost/",
    "https://localhost:3000/chemin?x=1",
    "http://vdh.localhost:3000/admin",
    "http://eglise-test.localhost:3000/",
    "http://A.B.Localhost:3000/", // les majuscules sont ramenées en minuscules
  ])("accepte %s", (adresse) => {
    expect(estUrlLocale(adresse)).toBe(true);
  });

  it.each([
    ["un site extérieur", "https://example.com/"],
    ["un domaine qui commence par localhost", "http://localhost.evil.com/"],
    ["un domaine qui contient .localhost au milieu", "http://vdh.localhost.evil.com/"],
    ["des identifiants qui cachent le vrai hôte", "http://localhost@evil.com/"],
    ["des identifiants avec mot de passe", "http://localhost:secret@evil.com/"],
    ["une adresse IP locale", "http://127.0.0.1:3000/"],
    ["une adresse IPv6 locale", "http://[::1]:3000/"],
    ["un fichier local", "file:///etc/passwd"],
    ["du JavaScript", "javascript:alert(1)"],
    ["un schéma de données", "data:text/html,<p>x</p>"],
    ["un nom accentué qui ressemble à localhost", "http://locаlhost/"], // le « а » est cyrillique
    ["un point final", "http://localhost./"],
    ["seulement « .localhost »", "http://.localhost/"],
    ["du texte qui n'est pas une adresse", "pas une adresse"],
    ["une chaîne vide", ""],
  ])("refuse %s", (_nom, adresse) => {
    expect(estUrlLocale(adresse)).toBe(false);
  });
});

describe("estSousRessourceLocale", () => {
  it("accepte aussi 127.0.0.1 (Supabase local), mais pas un site extérieur", () => {
    expect(estSousRessourceLocale("http://127.0.0.1:54321/rest/v1/")).toBe(true);
    expect(estSousRessourceLocale("http://vdh.localhost:3000/_next/static/a.js")).toBe(true);
    expect(estSousRessourceLocale("https://fonts.googleapis.com/css2")).toBe(false);
    expect(estSousRessourceLocale("http://127.0.0.1.evil.com/")).toBe(false);
  });
});
