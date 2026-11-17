import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  estNomDeSecret,
  estSecretExpose,
  lireExemple,
  lireGuide,
  variablesLues,
  verifier,
} from "./variables-env.mjs";

describe("lireExemple", () => {
  it("lit les variables, vides ou non, et les facultatives commentées", () => {
    const exemple = lireExemple(
      [
        "# Copier ce fichier en .env.local",
        "# Voir docs/guides/ENVIRONNEMENTS.md",
        "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321",
        "SUPABASE_SECRET_KEY=",
        "# SERVEUR SEULEMENT : contourne la RLS. Jamais de préfixe NEXT_PUBLIC_.",
        "# CONTROL_PLANE_TIMEOUT_MS=3000",
      ].join("\n"),
    );
    expect([...exemple.entries()]).toEqual([
      ["NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321"],
      ["SUPABASE_SECRET_KEY", ""],
      ["CONTROL_PLANE_TIMEOUT_MS", "3000"],
    ]);
  });
});

describe("lireGuide", () => {
  it("prend la première colonne du tableau, pas les noms cités dans le texte", () => {
    const guide = lireGuide(
      [
        "| Variable | Côté | Rôle |",
        "| --- | --- | --- |",
        "| `SUPABASE_SECRET_KEY` | **Serveur seulement** | Contourne la RLS |",
        "| `NEXT_PUBLIC_SENTRY_DSN` | Navigateur | Voir `SENTRY_AUTH_TOKEN` |",
        "| `CONTROL_PLANE_URL` / `CONTROL_PLANE_PUBLISHABLE_KEY` | Serveur | Facultatives |",
        "| `CELL_<RÉGION>_URL` | Serveur | Un modèle, pas un nom |",
        "Le `.gitignore` contient `.env*.local` et `QR_SIGNING_SECRET` est cité ici.",
      ].join("\n"),
    );
    expect([...guide]).toEqual([
      "SUPABASE_SECRET_KEY",
      "NEXT_PUBLIC_SENTRY_DSN",
      "CONTROL_PLANE_URL",
      "CONTROL_PLANE_PUBLISHABLE_KEY",
    ]);
  });
});

describe("variablesLues", () => {
  it.each([
    [
      "process.env.NOM",
      "const a = process.env.NEXT_PUBLIC_SENTRY_DSN;",
      ["NEXT_PUBLIC_SENTRY_DSN"],
    ],
    ["env.NOM", "if (env.VERCEL || env.VERCEL_ENV) return null;", ["VERCEL", "VERCEL_ENV"]],
    ['env["NOM"]', 'const b = env["DEV_FALLBACK_HOST"];', ["DEV_FALLBACK_HOST"]],
    [
      "une fonction de lecture qui reçoit env",
      'readDbConfig(env, "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")',
      ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"],
    ],
    ["une affectation", "env.NEXT_PUBLIC_SUPABASE_URL ??= lu.url;", ["NEXT_PUBLIC_SUPABASE_URL"]],
  ])("trouve %s", (_forme, source, attendu) => {
    expect([...variablesLues(source)].sort()).toEqual([...attendu].sort());
  });

  it.each([
    ["une chaîne en majuscules ordinaire", 'const statut = "NOT_FOUND"; log("APPEL_LENT");'],
    ["une chaîne passée à une fonction qui ne reçoit pas env", 'readFile(chemin, "UTF_EIGHT")'],
    [
      "un commentaire sur sa propre ligne",
      "// Next remplace « process.env.NEXT_PUBLIC_SECRET » à la compilation",
    ],
    ["un commentaire de fin de ligne", "const x = 1; // lire env.QR_SIGNING_SECRET plus tard"],
    ["un commentaire de bloc", " * process.env.SUPABASE_SECRET_KEY n'est jamais lue ici"],
    ["un nom fabriqué", "const nom = `CELL_${part}_URL`;"],
    ["une propriété d'un autre objet", "const t = environment.PORT; const u = myenv.HOME;"],
  ])("ne prend pas %s", (_cas, source) => {
    expect([...variablesLues(source)]).toEqual([]);
  });
});

describe("estNomDeSecret", () => {
  it.each([
    "SUPABASE_SECRET_KEY",
    "QR_SIGNING_SECRET",
    "SEND_EMAIL_HOOK_SECRET",
    "VAPID_PRIVATE_KEY",
    "SENTRY_AUTH_TOKEN",
    "SUPABASE_DB_PASSWORD",
    "RESEND_API_KEY",
    "NEXT_PUBLIC_SUPABASE_SECRET_KEY",
  ])("%s est un secret", (nom) => {
    expect(estNomDeSecret(nom)).toBe(true);
  });

  it.each([
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
    "CONTROL_PLANE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SENTRY_DSN",
    "CONTROL_PLANE_TIMEOUT_MS",
    "KEYCLOAK_URL", // KEY au début n'est pas une clé
    "TOKENIZER_MODE", // TOKEN collé à un autre mot n'est pas un jeton
  ])("%s n'est pas un secret", (nom) => {
    expect(estNomDeSecret(nom)).toBe(false);
  });
});

describe("estSecretExpose", () => {
  it.each([
    "NEXT_PUBLIC_SUPABASE_SECRET_KEY",
    "NEXT_PUBLIC_QR_SIGNING_SECRET",
    "NEXT_PUBLIC_RESEND_API_KEY",
    "NEXT_PUBLIC_SENTRY_AUTH_TOKEN",
  ])("refuse %s", (nom) => {
    expect(estSecretExpose(nom)).toBe(true);
  });

  it.each([
    "SUPABASE_SECRET_KEY",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_POSTHOG_KEY",
  ])("accepte %s", (nom) => {
    expect(estSecretExpose(nom)).toBe(false);
  });
});

describe("verifier", () => {
  const exemple = new Map([
    ["NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321"],
    ["SUPABASE_SECRET_KEY", ""],
  ]);
  const guide = new Set(["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]);

  it("accepte des fichiers d'accord, en ignorant les variables de la plateforme", () => {
    const lues = new Set(["NEXT_PUBLIC_SUPABASE_URL", "VERCEL_ENV", "NODE_ENV"]);
    expect(verifier({ lues, exemple, guide })).toEqual([]);
  });

  it("refuse une variable lue mais absente des deux fichiers", () => {
    const lues = new Set(["NOUVELLE_VARIABLE"]);
    expect(verifier({ lues, exemple, guide })).toEqual([
      "NOUVELLE_VARIABLE est lue par le code mais absente de apps/web/.env.example",
      "NOUVELLE_VARIABLE est lue par le code mais absente du tableau de docs/guides/ENVIRONNEMENTS.md",
    ]);
  });

  it("refuse un écart entre .env.example et le guide, dans les deux sens", () => {
    const problemes = verifier({
      lues: new Set(),
      exemple: new Map([...exemple, ["SEULEMENT_DANS_EXEMPLE", ""]]),
      guide: new Set([...guide, "SEULEMENT_DANS_GUIDE"]),
    });
    expect(problemes).toContain(
      "SEULEMENT_DANS_EXEMPLE est dans .env.example mais absente du tableau de ENVIRONNEMENTS.md",
    );
    expect(problemes).toContain(
      "SEULEMENT_DANS_GUIDE est dans le tableau de ENVIRONNEMENTS.md mais absente de .env.example",
    );
  });

  it("refuse un secret préfixé NEXT_PUBLIC_, où qu'il apparaisse", () => {
    const problemes = verifier({
      lues: new Set(["NEXT_PUBLIC_SUPABASE_SECRET_KEY"]),
      exemple,
      guide,
    });
    expect(problemes).toContain(
      "NEXT_PUBLIC_SUPABASE_SECRET_KEY : nom de secret avec le préfixe NEXT_PUBLIC_ (règle 3)",
    );
  });

  it("refuse un secret rempli dans .env.example, sans jamais citer sa valeur", () => {
    const valeur = "sb_secret_NE_DOIT_PAS_FUIR";
    const problemes = verifier({
      lues: new Set(),
      exemple: new Map([...exemple, ["SUPABASE_SECRET_KEY", valeur]]),
      guide,
    });
    expect(problemes).toEqual([
      "SUPABASE_SECRET_KEY : un secret doit rester vide dans .env.example",
    ]);
    expect(problemes.join("\n")).not.toContain(valeur);
  });
});

// Le vrai dépôt : c'est ce test que la CI fait échouer si le code, .env.example et le guide divergent.
describe("le dépôt", () => {
  const racine = fileURLToPath(new URL("../..", import.meta.url));
  const DOSSIERS = ["apps", "packages", "scripts"];
  const IGNORES = new Set([
    "node_modules",
    ".next",
    "dist",
    ".turbo",
    "coverage",
    "test-results",
    "playwright-report",
  ]);
  const EXTENSIONS = /\.(ts|tsx|mjs|cjs|js)$/;
  // Les tests posent de fausses variables exprès : ils ne comptent pas
  const TESTS = /\.(test|spec)\.[a-z]+$/;

  function fichiersSource(dossier) {
    const fichiers = [];
    for (const entree of readdirSync(dossier, { withFileTypes: true })) {
      if (IGNORES.has(entree.name)) continue;
      const chemin = join(dossier, entree.name);
      if (entree.isDirectory()) fichiers.push(...fichiersSource(chemin));
      else if (EXTENSIONS.test(entree.name) && !TESTS.test(entree.name)) fichiers.push(chemin);
    }
    return fichiers;
  }

  it("le code, apps/web/.env.example et docs/guides/ENVIRONNEMENTS.md sont d'accord", () => {
    const lues = new Set();
    for (const dossier of DOSSIERS) {
      for (const fichier of fichiersSource(join(racine, dossier))) {
        for (const nom of variablesLues(readFileSync(fichier, "utf8"))) lues.add(nom);
      }
    }
    const exemple = lireExemple(readFileSync(join(racine, "apps/web/.env.example"), "utf8"));
    const guide = lireGuide(readFileSync(join(racine, "docs/guides/ENVIRONNEMENTS.md"), "utf8"));

    // Garde-fou : si le parcours ne trouvait rien, le test passerait sans rien vérifier
    expect(lues.has("NEXT_PUBLIC_SUPABASE_URL")).toBe(true);
    expect(exemple.size).toBeGreaterThan(5);

    expect(verifier({ lues, exemple, guide })).toEqual([]);
  });
});
