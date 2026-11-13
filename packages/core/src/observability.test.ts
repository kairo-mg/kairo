import { describe, expect, it } from "vitest";
import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from "./observability";

const UUID = "0a000000-0000-4000-8000-000000000001";

describe("scrubText : règle 3, les textes", () => {
  it.each([
    ["Échec pour paul.martin@exemple.com", "Échec pour [courriel]"],
    ["Contact : A_b+c@sous.domaine.example.org.", "Contact : [courriel]."],
    ["Appeler le +1 (450) 555-0199 demain", "Appeler le [numéro] demain"],
    ["tel 450-555-0199", "tel [numéro]"],
    ["Authorization: Bearer abc123.def456", "Authorization: Bearer [jeton]"],
    ["jeton eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl fin", "jeton [jeton] fin"],
    ["clé sb_secret_AbCdEf123_xyz", "clé [clé]"],
    ["clé sb_publishable_AbCdEf123", "clé [clé]"],
  ])("%s", (entree, attendu) => {
    expect(scrubText(entree)).toBe(attendu);
  });

  it("laisse intact un message technique ordinaire", () => {
    const message =
      "TypeError: Cannot read properties of undefined (reading 'theme') at layout.tsx:42";
    expect(scrubText(message)).toBe(message);
  });

  it("ne prend pas un identifiant UUID ni une version pour un numéro de téléphone", () => {
    expect(scrubText(`communauté ${UUID}`)).toBe(`communauté ${UUID}`);
    expect(scrubText("next 16.4.5 et react 19.3.0")).toBe("next 16.4.5 et react 19.3.0");
  });
});

describe("scrubUrl : règle 2, les paramètres", () => {
  it.each([
    [
      "https://vdh.kairo.app/c/saint-hyacinthe?t=JETON-QR",
      "https://vdh.kairo.app/c/saint-hyacinthe",
    ],
    ["https://x.test/page#access_token=SECRET", "https://x.test/page"],
    ["/inscription?email=paul@exemple.com&x=1#haut", "/inscription"],
    ["https://x.test/a/b", "https://x.test/a/b"],
  ])("%s", (entree, attendu) => {
    expect(scrubUrl(entree)).toBe(attendu);
  });

  it("filtre aussi un courriel placé dans le chemin", () => {
    expect(scrubUrl("https://x.test/membres/paul@exemple.com/fiche")).toBe(
      "https://x.test/membres/[courriel]/fiche",
    );
  });
});

describe("scrubBreadcrumb : le fil d'Ariane", () => {
  it("abandonne la console et les clics", () => {
    expect(scrubBreadcrumb({ category: "console", message: "mot de passe : 1234" })).toBeNull();
    expect(scrubBreadcrumb({ category: "ui.click", message: "button#envoyer" })).toBeNull();
    expect(scrubBreadcrumb({ category: "ui.input", message: "input[name=courriel]" })).toBeNull();
  });

  it("garde une requête réseau sans paramètres, ni corps, ni en-têtes", () => {
    const pas = scrubBreadcrumb({
      category: "fetch",
      data: {
        url: "https://x.supabase.co/rest/v1/persons?email=eq.paul@exemple.com",
        method: "GET",
        status_code: 200,
        request_body: '{"nom":"Paul"}',
        headers: { apikey: "SECRET" },
      },
    });
    expect(pas).toEqual({
      category: "fetch",
      data: { url: "https://x.supabase.co/rest/v1/persons", method: "GET", status_code: 200 },
    });
  });

  it("filtre le message d'une navigation", () => {
    const pas = scrubBreadcrumb({ category: "navigation", message: "vers paul@exemple.com" });
    expect(pas?.message).toBe("vers [courriel]");
  });
});

describe("scrubEvent", () => {
  const evenement = {
    event_id: "e1",
    level: "error",
    platform: "javascript",
    message: "Échec pour paul@exemple.com",
    user: { id: "u1", email: "paul@exemple.com", ip_address: "203.0.113.7", username: "Paul" },
    server_name: "ordinateur-de-paul",
    extra: { note: "Note pastorale confidentielle" },
    modules: { next: "16.4.5" },
    request: {
      method: "POST",
      url: "https://vdh.kairo.app/inscription?t=JETON#x",
      cookies: { session: "SECRET" },
      headers: { cookie: "session=SECRET", authorization: "Bearer SECRET", "user-agent": "X" },
      data: { courriel: "paul@exemple.com", mot_de_passe: "secret" },
      query_string: "t=JETON",
      env: { REMOTE_ADDR: "203.0.113.7" },
    },
    tags: {
      community_id: UUID,
      church_id: "pas-un-uuid",
      email: "paul@exemple.com",
      user_id: "u1",
      runtime: "node",
    },
    contexts: {
      browser: { name: "Chrome" },
      os: { name: "Windows" },
      user: { id: "u1" },
      device: { model: "iPhone de Paul" },
    },
    exception: {
      values: [
        {
          type: "Error",
          value: "Impossible d'écrire à +1 450 555 0199",
          stacktrace: {
            frames: [
              { filename: "app/page.tsx", lineno: 3, vars: { courriel: "paul@exemple.com" } },
            ],
          },
        },
      ],
    },
    breadcrumbs: [
      { category: "console", message: "x" },
      { category: "fetch", data: { url: "https://x.test/a?b=c" } },
    ],
  };

  const propre = scrubEvent(evenement);
  const texte = JSON.stringify(propre);

  it("règle 1 : ni utilisateur, ni adresse IP, ni nom de machine, ni données libres", () => {
    expect(propre).not.toHaveProperty("user");
    expect(propre).not.toHaveProperty("server_name");
    expect(propre).not.toHaveProperty("extra");
    expect(propre).not.toHaveProperty("modules");
    expect(texte).not.toContain("203.0.113.7");
  });

  it("règle 2 : la requête ne garde que la méthode et l'adresse sans paramètres", () => {
    expect(propre.request).toEqual({ method: "POST", url: "https://vdh.kairo.app/inscription" });
  });

  it("règle 3 : aucun courriel, numéro ni jeton nulle part", () => {
    for (const interdit of ["paul@exemple.com", "555 0199", "SECRET", "JETON", "Note pastorale"]) {
      expect(texte).not.toContain(interdit);
    }
    expect(propre.message).toBe("Échec pour [courriel]");
  });

  it("règle 3 : les variables locales des cadres de pile sont retirées", () => {
    const cadre = (propre.exception as { values: { stacktrace: { frames: object[] } }[] }).values[0]
      ?.stacktrace.frames[0];
    expect(cadre).toEqual({ filename: "app/page.tsx", lineno: 3 });
  });

  it("règle 4 : seuls community_id et church_id (en UUID) et les étiquettes techniques restent", () => {
    expect(propre.tags).toEqual({ community_id: UUID, runtime: "node" });
  });

  it("garde les contextes techniques seulement", () => {
    expect(propre.contexts).toEqual({ browser: { name: "Chrome" }, os: { name: "Windows" } });
  });

  it("filtre le fil d'Ariane", () => {
    expect(propre.breadcrumbs).toEqual([{ category: "fetch", data: { url: "https://x.test/a" } }]);
  });

  it("garde l'identifiant, le niveau et la plateforme (de quoi traiter l'erreur)", () => {
    expect(propre).toMatchObject({ event_id: "e1", level: "error", platform: "javascript" });
  });

  it("ne modifie pas l'événement reçu", () => {
    expect(evenement.user.email).toBe("paul@exemple.com");
    expect(evenement.request.cookies).toEqual({ session: "SECRET" });
  });

  it("refuse un church_id qui n'est pas un UUID, même s'il y ressemble", () => {
    const e = scrubEvent({
      tags: { community_id: `${UUID}; drop table`, church_id: UUID.toUpperCase() },
    });
    expect(e.tags).toEqual({ church_id: UUID.toUpperCase() });
  });

  it("supporte un événement presque vide", () => {
    expect(scrubEvent({})).toEqual({});
    expect(
      scrubEvent({ request: "n'importe quoi", tags: 3, contexts: null, breadcrumbs: "x" }),
    ).toEqual({});
  });
});
