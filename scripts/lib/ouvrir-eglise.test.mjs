import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { hashInvitationToken } from "../../packages/core/src/invitations.ts";
import { MODULE_KEYS } from "../../packages/core/src/modules.ts";
import { themeSchema } from "../../packages/core/src/schemas/theme.ts";
import {
  LOGO_TAILLE_MAX,
  MODULES,
  MODULES_PAR_DEFAUT,
  cheminLogo,
  empreinteJeton,
  genererJeton,
  lienInvitation,
  lireArguments,
  messageErreurBase,
  nomDeCible,
  origineInvitation,
  preparerTheme,
  typeLogo,
} from "./ouvrir-eglise.mjs";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const inviter = [
  "inviter-super-admin",
  "--eglise",
  EGLISE,
  "--courriel",
  " Premier.Admin@Exemple.test ",
  "--prenom",
  "Prénom",
  "--nom",
  "Nom",
  "--adresse",
  "https://vdh.exemple.test",
];

describe("lireArguments", () => {
  it("lit une invitation du premier super admin (courriel en minuscules, adresse réduite à l'origine)", () => {
    expect(lireArguments(inviter)).toEqual({
      action: "inviter-super-admin",
      eglise: EGLISE,
      courriel: "premier.admin@exemple.test",
      prenom: "Prénom",
      nom: "Nom",
      adresse: "https://vdh.exemple.test",
    });
  });

  it("lit la nomination du premier pasteur principal", () => {
    expect(
      lireArguments([
        "nommer-pasteur-principal",
        "--eglise",
        EGLISE,
        "--courriel",
        "pasteur@exemple.test",
      ]),
    ).toEqual({
      action: "nommer-pasteur-principal",
      eglise: EGLISE,
      courriel: "pasteur@exemple.test",
    });
  });

  it("refuse une action inconnue, un argument manquant, répété, inattendu ou mal formé", () => {
    for (const argv of [
      ["supprimer", "--eglise", EGLISE],
      ["nommer-pasteur-principal", "--eglise", EGLISE],
      [
        "nommer-pasteur-principal",
        "--eglise",
        EGLISE,
        "--eglise",
        EGLISE,
        "--courriel",
        "a@b.test",
      ],
      [
        "nommer-pasteur-principal",
        "--eglise",
        EGLISE,
        "--courriel",
        "a@b.test",
        "--role",
        "pastor",
      ],
      ["nommer-pasteur-principal", "--eglise", "--courriel", "a@b.test"],
      ["nommer-pasteur-principal", "eglise", EGLISE, "--courriel", "a@b.test"],
      ["nommer-pasteur-principal", "--eglise", "pas-un-uuid", "--courriel", "a@b.test"],
      ["nommer-pasteur-principal", "--eglise", EGLISE, "--courriel", "pas un courriel"],
      [...inviter.slice(0, 7), "--nom", "x".repeat(101), "--adresse", "https://vdh.exemple.test"],
    ]) {
      expect(lireArguments(argv), argv.join(" ")).toHaveProperty("erreur");
    }
  });

  it("ne recopie jamais une valeur saisie dans l'erreur", () => {
    const resultat = lireArguments([
      "nommer-pasteur-principal",
      "--eglise",
      EGLISE,
      "--courriel",
      "secret@@x",
    ]);
    expect(JSON.stringify(resultat)).not.toContain("secret");
  });
});

describe("origineInvitation", () => {
  it("accepte https, et http seulement pour localhost", () => {
    expect(origineInvitation("https://vdh.exemple.test/")).toBe("https://vdh.exemple.test");
    expect(origineInvitation("http://vdh.localhost:3000")).toBe("http://vdh.localhost:3000");
  });

  it("refuse http distant, un chemin, des paramètres, des identifiants ou un autre schéma", () => {
    for (const texte of [
      "http://vdh.exemple.test",
      "https://vdh.exemple.test/admin",
      "https://vdh.exemple.test/?x=1",
      "https://vdh.exemple.test/#x",
      "https://user:pass@vdh.exemple.test",
      "javascript:alert(1)",
      "vdh.exemple.test",
    ]) {
      expect(origineInvitation(texte), texte).toBeNull();
    }
  });
});

describe("jeton et lien", () => {
  it("donne un jeton de 32 octets en base64url, différent à chaque fois", () => {
    const a = genererJeton();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(genererJeton()).not.toBe(a);
  });

  it("calcule la même empreinte que l'application (packages/core)", async () => {
    const jeton = genererJeton();
    expect(empreinteJeton(jeton)).toBe(await hashInvitationToken(jeton));
  });

  it("construit le lien de la page d'activation", () => {
    expect(lienInvitation("https://vdh.exemple.test", "abc")).toBe(
      "https://vdh.exemple.test/admin/invitation?jeton=abc",
    );
  });
});

describe("nomDeCible et messageErreurBase", () => {
  it("nomme la base locale « local » et une base distante par son hôte", () => {
    expect(nomDeCible("http://127.0.0.1:54321")).toBe("local");
    expect(nomDeCible("https://abcd.supabase.co")).toBe("abcd.supabase.co");
  });

  it("traduit les refus de la base sans rien de la requête", () => {
    expect(
      messageErreurBase(409, { code: "23505", message: "Cette église a déjà un super admin" }),
    ).toBe("Refusé par la base : Cette église a déjà un super admin");
    expect(messageErreurBase(401, null)).toMatch(/Clé refusée/);
    expect(messageErreurBase(500, { code: "XX000" })).toBe("Erreur de la base (HTTP 500, XX000).");
  });

  it("distingue un droit manquant (42501) et une fonction absente d'une clé refusée", () => {
    const droit = messageErreurBase(403, {
      code: "42501",
      message: "permission denied for table persons",
    });
    expect(droit).toMatch(/Droit manquant/);
    expect(droit).not.toMatch(/Clé refusée/);
    // En 401, la requête est passée en anonyme : la clé n'est pas reconnue
    expect(messageErreurBase(401, { code: "42501" })).toMatch(/Clé refusée/);
    expect(messageErreurBase(404, { code: "PGRST202" })).toMatch(/Fonction absente/);
    expect(messageErreurBase(404, { code: "42883" })).toMatch(/Fonction absente/);
    expect(messageErreurBase(403, { code: "PGRST301" })).toMatch(/Clé refusée/);
    expect(messageErreurBase(401, { message: "Invalid API key" })).toMatch(/Clé refusée/);
  });
});

const creer = [
  "creer-communaute",
  "--communaute",
  "nouvelle-communaute",
  "--nom-communaute",
  " Nouvelle communauté ",
  "--domaine",
  "Nouvelle.Exemple.test",
  "--eglise",
  "premiere-eglise",
  "--nom-eglise",
  "Première église",
  "--ville",
  "Saint-Hyacinthe",
];

describe("creer-communaute", () => {
  it("lit une création avec les valeurs par défaut (Canada, fuseau de Montréal, CAD, français, modules)", () => {
    expect(lireArguments(creer)).toEqual({
      action: "creer-communaute",
      communaute: "nouvelle-communaute",
      nomCommunaute: "Nouvelle communauté",
      domaine: "nouvelle.exemple.test",
      eglise: "premiere-eglise",
      nomEglise: "Première église",
      ville: "Saint-Hyacinthe",
      pays: "CA",
      fuseau: "America/Toronto",
      devise: "CAD",
      langue: "fr",
      modules: MODULES_PAR_DEFAUT,
    });
  });

  it("garde le thème, le logo et les modules choisis", () => {
    const lu = lireArguments([
      ...creer,
      "--theme",
      "scripts/themes/vases-d-honneur.json",
      "--logo",
      "logo.png",
      "--modules",
      "presences, streak",
      "--fuseau",
      "America/Vancouver",
    ]);
    expect(lu).toMatchObject({
      theme: "scripts/themes/vases-d-honneur.json",
      logo: "logo.png",
      modules: ["presences", "streak"],
      fuseau: "America/Vancouver",
    });
  });

  it.each([
    [["--communaute", "Vases d'honneur"], /--communaute/],
    [["--eglise", "Saint Hyacinthe"], /--eglise/],
    [["--domaine", "https://vasesdhonneur.exemple.com"], /--domaine/],
    [["--domaine", "vasesdhonneur.exemple.com/admin"], /--domaine/],
    [["--domaine", "localhost"], /--domaine/],
    [["--pays", "Canada"], /--pays/],
    [["--devise", "cad"], /--devise/],
    [["--langue", "de"], /--langue/],
    [["--fuseau", "Amerique/Nulle-Part"], /--fuseau/],
    [["--modules", "presences,casino"], /--modules/],
    [["--modules", "streak"], /série de présences/],
    [["--nom-eglise", "x".repeat(101)], /100 caractères/],
  ])("refuse %j", (remplacement, message) => {
    const argv = [...creer];
    const position = argv.indexOf(remplacement[0]);
    if (position >= 0) argv[position + 1] = remplacement[1];
    else argv.push(...remplacement);
    const lu = lireArguments(argv);
    expect(lu).toHaveProperty("erreur");
    expect(lu.erreur).toMatch(message);
  });

  it("refuse un argument manquant ou inattendu", () => {
    expect(lireArguments(creer.slice(0, -2))).toEqual({ erreur: "Argument manquant : --ville." });
    expect(lireArguments([...creer, "--courriel", "a@b.test"])).toEqual({
      erreur: "Argument inattendu : --courriel.",
    });
  });

  it("utilise la même liste de modules que l'application", () => {
    expect(MODULES).toEqual([...MODULE_KEYS]);
    expect(MODULES_PAR_DEFAUT).not.toContain("birthdays");
  });
});

describe("changer-logo", () => {
  it("lit l'identifiant de la communauté et le fichier", () => {
    expect(
      lireArguments([
        "changer-logo",
        "--communaute",
        "0A000000-0000-4000-8000-000000000001",
        "--logo",
        "logo.svg",
      ]),
    ).toEqual({
      action: "changer-logo",
      communaute: "0a000000-0000-4000-8000-000000000001",
      logo: "logo.svg",
    });
  });

  it("refuse un slug à la place de l'identifiant", () => {
    expect(
      lireArguments(["changer-logo", "--communaute", "vasesdhonneur", "--logo", "logo.png"]),
    ).toEqual({
      erreur: "--communaute doit être l'identifiant (UUID) de la communauté.",
    });
  });
});

describe("preparerTheme", () => {
  it("sort la couleur principale du thème (la base refuse qu'elle soit aux deux endroits)", () => {
    expect(preparerTheme({ "brand-primary": "#006C69", "brand-secondary": "#CEAD1E" })).toEqual({
      couleurPrincipale: "#006C69",
      theme: { "brand-secondary": "#CEAD1E" },
    });
    expect(preparerTheme({})).toEqual({ couleurPrincipale: null, theme: {} });
  });

  it("refuse ce qui n'est pas un objet de textes, et une couleur principale invalide", () => {
    expect(preparerTheme([])).toHaveProperty("erreur");
    expect(preparerTheme({ line: 3 })).toHaveProperty("erreur");
    expect(preparerTheme({ "brand-primary": "vert" })).toHaveProperty("erreur");
  });

  it("le thème de Vases d'honneur est valide pour l'application", async () => {
    const fichier = JSON.parse(
      await readFile(new URL("../themes/vases-d-honneur.json", import.meta.url), "utf8"),
    );
    const { couleurPrincipale, theme } = preparerTheme(fichier);
    expect(couleurPrincipale).toBe("#006C69");
    expect(themeSchema.safeParse(theme).success).toBe(true);
  });
});

describe("typeLogo et cheminLogo", () => {
  it("accepte PNG, SVG et WebP de 1 Mio au plus", () => {
    expect(typeLogo("Logo.PNG", 1000)).toEqual({ extension: "png", type: "image/png" });
    expect(typeLogo("logo.svg", LOGO_TAILLE_MAX)).toEqual({
      extension: "svg",
      type: "image/svg+xml",
    });
    expect(typeLogo("logo.webp", 10)).toEqual({ extension: "webp", type: "image/webp" });
  });

  it("refuse un autre format, un fichier trop lourd ou vide", () => {
    expect(typeLogo("logo.jpg", 10)).toHaveProperty("erreur");
    expect(typeLogo("logo", 10)).toHaveProperty("erreur");
    expect(typeLogo("logo.png", LOGO_TAILLE_MAX + 1)).toHaveProperty("erreur");
    expect(typeLogo("logo.png", 0)).toHaveProperty("erreur");
  });

  it("place le logo dans le dossier de la communauté", () => {
    expect(cheminLogo("0a000000-0000-4000-8000-000000000001", "png")).toBe(
      "communities/0a000000-0000-4000-8000-000000000001/logo.png",
    );
  });
});
