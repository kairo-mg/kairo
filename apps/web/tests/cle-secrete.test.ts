import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Règle 3 : la clé secrète ne doit JAMAIS atteindre le navigateur. Garde-fou : aucun fichier « use client » n'importe
// le module de la clé secrète, et seuls les fichiers prévus l'importent (une nouvelle utilisation doit être justifiée).
const RACINE = join(import.meta.dirname, "..");
// Chaque ajout doit être justifié dans le fichier concerné (règle 3)
const AUTORISES = [
  // Décision 35 : la connexion par numéro de téléphone (login_email_for_phone : clé secrète seulement, l'adresse du
  // compte ne sort jamais du serveur)
  "app/(auth)/connexion/actions.ts",
  // Lot E2 : retirer la marque « adresse à confirmer » (app_metadata, que la personne ne peut pas écrire elle-même),
  // une fois le code vérifié pour l'adresse du compte connecté
  "app/(fidele)/confirmer-adresse-actions.ts",
  // Décision 35 : vérifier l'ancien mot de passe (verify_user_password) et retirer la marque « mot de passe provisoire »
  "app/(fidele)/moi/reglages/securite-actions.ts",
  // Décision 35 : reporter sur le compte le courriel que l'accueil ajoute à une fiche inscrite avec un téléphone seulement
  "app/admin/(espace)/fideles/fiche-edition-actions.ts",
  // V06-07 : la file des courriels d'un message (claim_message_emails, finish_message_emails : clé secrète seulement)
  "app/admin/(espace)/messages/actions.ts",
  "app/admin/invitation/actions.ts",
  // V06-18 : la file des notifications poussées (claim_push_deliveries, finish_push_deliveries : clé secrète seulement),
  // réveillée par la base (secret partagé) ou lancée après un envoi
  "app/api/push/file/route.ts",
  "app/inscription/actions.ts",
  "lib/attendance-scan.ts",
  "lib/member-invitations.ts",
  "lib/push/lancer.ts",
  // Décision 36 : relier le compte d'une demande validée par l'accueil (QR imprimé) et lui envoyer son code
  "lib/registration-requests.ts",
  "lib/securite/blocage.ts",
  "lib/securite/double-authentification.ts",
];

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    if (["node_modules", ".next", "e2e", "tests"].includes(e.name)) return [];
    const chemin = join(dossier, e.name);
    return e.isDirectory() ? fichiers(chemin) : /\.(ts|tsx)$/.test(e.name) ? [chemin] : [];
  });
}

describe("clé secrète (règle 3)", () => {
  const sources = fichiers(RACINE).map((chemin) => ({
    chemin: chemin.slice(RACINE.length + 1),
    texte: readFileSync(chemin, "utf8"),
  }));
  const importeAdmin = (texte: string) => /from\s+["'][^"']*supabase\/admin["']/.test(texte);

  it("aucun composant client n'importe le module de la clé secrète", () => {
    const fautifs = sources.filter(
      (s) => /^["']use client["']/m.test(s.texte) && importeAdmin(s.texte),
    );
    expect(fautifs.map((s) => s.chemin)).toEqual([]);
  });

  it("seuls les fichiers prévus l'importent", () => {
    expect(
      sources
        .filter((s) => importeAdmin(s.texte))
        .map((s) => s.chemin)
        .sort(),
    ).toEqual(AUTORISES);
  });

  // Correctifs de la PR 162 et du 28 décembre 2026 : en production, service_role n'a AUCUN droit sur les tables de
  // public (seules les fonctions qui lui sont données). Une lecture .from("…") avec la clé secrète passe en local
  // (privilèges par défaut de la CLI) et échoue en production. Les fichiers de la clé secrète passent donc par .rpc().
  it("les fichiers de la clé secrète ne lisent aucune table directement", () => {
    expect(
      sources
        .filter((s) => importeAdmin(s.texte) && /\.from\(\s*["'`]/.test(s.texte))
        .map((s) => s.chemin),
    ).toEqual([]);
  });

  it("aucune variable NEXT_PUBLIC_ ne porte la clé secrète", () => {
    expect(
      sources.filter((s) => /NEXT_PUBLIC_\w*SECRET/.test(s.texte)).map((s) => s.chemin),
    ).toEqual([]);
  });
});
