import { describe, expect, it } from "vitest";
import { decrireAppareil } from "../lib/admin/appareils";
import { AVERTISSEMENT_MS, INACTIVITE_MS, etatInactivite } from "../lib/admin/inactivite";

// V02-16 · Reconnaître un appareil ; décider de l'avertissement et de la déconnexion après inactivité.
describe("decrireAppareil", () => {
  it.each([
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
      { navigateur: "chrome", systeme: "windows" },
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0",
      { navigateur: "edge", systeme: "windows" },
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      { navigateur: "safari", systeme: "iphone" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36",
      { navigateur: "samsung", systeme: "android" },
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:131.0) Gecko/20100101 Firefox/131.0",
      { navigateur: "firefox", systeme: "macos" },
    ],
    [
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
      { navigateur: "chrome", systeme: "linux" },
    ],
    ["", { navigateur: "autre", systeme: "autre" }],
  ])("%s", (ua, attendu) => {
    expect(decrireAppareil(ua)).toEqual(attendu);
  });

  it("une signature absente : « autre »", () => {
    expect(decrireAppareil(null)).toEqual({ navigateur: "autre", systeme: "autre" });
  });
});

describe("etatInactivite", () => {
  const debut = 1_000_000;
  it("actif juste avant l'avertissement", () => {
    expect(etatInactivite(debut, debut + INACTIVITE_MS - AVERTISSEMENT_MS - 1)).toBe("actif");
  });
  it("avertir les 5 dernières minutes", () => {
    expect(etatInactivite(debut, debut + INACTIVITE_MS - AVERTISSEMENT_MS)).toBe("avertir");
    expect(etatInactivite(debut, debut + INACTIVITE_MS - 1)).toBe("avertir");
  });
  it("déconnecter à 30 minutes", () => {
    expect(INACTIVITE_MS).toBe(30 * 60_000);
    expect(etatInactivite(debut, debut + INACTIVITE_MS)).toBe("deconnecter");
  });
});
