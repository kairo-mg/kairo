import { createAdminClient } from "../supabase/admin";

// V02-17 · Blocage après 5 essais, PAR COMPTE (Supabase ne limite que par adresse IP).
// Les fonctions SQL ne s'ouvrent qu'à la clé secrète : sinon n'importe qui bloquerait n'importe quel compte en appelant
// l'API. Deuxième usage justifié de la clé secrète (voir lib/supabase/admin.ts et tests/cle-secrete.test.ts).
// Toute erreur est levée : l'appelant refuse alors la connexion (« fermé par défaut » : sans contrôle des essais, pas
// de connexion). Jamais le courriel dans un journal.

export type SorteDEssai = "password" | "email_code" | "totp";

export async function estBloque(
  cellule: string,
  email: string,
  sorte: SorteDEssai,
): Promise<boolean> {
  const { data, error } = await createAdminClient(cellule).rpc("login_locked_until", {
    p_email: email,
    p_kind: sorte,
  });
  if (error !== null) throw new Error(`Blocage : lecture impossible (${error.code})`);
  return data !== null;
}

// Renvoie vrai si CET échec vient de déclencher le blocage (pour prévenir une seule fois)
export async function noterEchec(
  cellule: string,
  email: string,
  sorte: SorteDEssai,
): Promise<boolean> {
  const { data, error } = await createAdminClient(cellule).rpc("register_login_failure", {
    p_email: email,
    p_kind: sorte,
  });
  if (error !== null) throw new Error(`Blocage : enregistrement impossible (${error.code})`);
  return data === true;
}

export async function effacerEchecs(
  cellule: string,
  email: string,
  sorte: SorteDEssai,
): Promise<void> {
  const { error } = await createAdminClient(cellule).rpc("clear_login_failures", {
    p_email: email,
    p_kind: sorte,
  });
  if (error !== null) throw new Error(`Blocage : remise à zéro impossible (${error.code})`);
}

// Les super admins à prévenir (ceux des églises de cette communauté où le compte a un rôle d'administration)
export async function destinatairesDeLAlerte(
  cellule: string,
  communaute: string,
  email: string,
): Promise<{ email: string; prenom: string }[]> {
  const { data, error } = await createAdminClient(cellule).rpc("lockout_notification_recipients", {
    p_community: communaute,
    p_email: email,
  });
  if (error !== null || !Array.isArray(data)) return [];
  return data.map((d) => ({ email: d.email, prenom: d.first_name }));
}
