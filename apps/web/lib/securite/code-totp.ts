import type { SessionClient } from "@kairo/db";
import { journaliser } from "../journal";
import { effacerEchecs, estBloque, noterEchec } from "./blocage";

// Lot G2 · Redemander le code de l'application d'authentification avant un changement sensible de « Mon compte »
// (mot de passe, codes de secours) : même règle qu'à la connexion. Le facteur vient de la SESSION, jamais du
// formulaire ; 5 essais au plus (blocage par compte, V02-17). Toute erreur refuse (« fermé par défaut »).
export type ResultatCodeTotp = "ok" | "code" | "bloque" | "technique";

export async function verifierCodeTotp(
  supabase: SessionClient,
  cellule: string,
  email: string,
  code: string,
): Promise<ResultatCodeTotp> {
  try {
    if (await estBloque(cellule, email, "totp")) return "bloque";
    const facteurs = await supabase.auth.mfa.listFactors();
    const facteur = facteurs.data?.totp[0];
    if (!facteur) return "technique";
    const verification = await supabase.auth.mfa.challengeAndVerify({ factorId: facteur.id, code });
    if (verification.error !== null) {
      journaliser("compte.totp_refuse", verification.error);
      return (await noterEchec(cellule, email, "totp")) ? "bloque" : "code";
    }
    await effacerEchecs(cellule, email, "totp");
    return "ok";
  } catch {
    journaliser("compte.totp_refuse", "exception");
    return "technique";
  }
}
