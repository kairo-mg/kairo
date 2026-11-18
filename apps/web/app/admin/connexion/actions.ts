"use server";

import { loginEmailSchema, loginPasswordSchema } from "@kairo/core";
import { findAdminChurchIds } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";

// V02-08 · Connexion de l'administration : courriel et mot de passe (créé à l'activation du compte, V02-10).
//
// Règles :
//   - Un seul message pour un courriel inconnu OU un mauvais mot de passe : rien n'est révélé sur les comptes.
//   - Il faut un rôle d'administration dans une église de CETTE communauté (admin_church_ids). Sinon (fidèle sans
//     rôle, compte d'une autre communauté), la session est fermée aussitôt.
//   - Pas de redirect() ici (voir app/(auth)/connexion/actions.ts) : le navigateur charge /admin lui-même.
//   - La double authentification (code de l'application d'authentification) s'ajoutera ici avec V02-10 et V02-11.
//   - Jamais le courriel ni le mot de passe dans un journal.

export type EtatConnexionAdmin =
  { etape: "formulaire"; erreur?: "identifiants" | "acces" | "technique" } | { etape: "connecte" };

function journaliser(evenement: string, code: string | undefined) {
  console.warn(JSON.stringify({ evenement, code: code ?? "inconnu" }));
}

export async function actionConnexionAdmin(
  _precedent: EtatConnexionAdmin,
  formulaire: FormData,
): Promise<EtatConnexionAdmin> {
  const email = loginEmailSchema.safeParse(formulaire.get("email"));
  const motDePasse = loginPasswordSchema.safeParse(formulaire.get("password"));
  // Un courriel mal écrit ou un mot de passe vide : le même message qu'un mauvais mot de passe
  if (!email.success || !motDePasse.success) return { etape: "formulaire", erreur: "identifiants" };

  const [supabase, community] = await Promise.all([getServerSupabase(), getCurrentCommunity()]);
  if (supabase === null || community === null) return { etape: "formulaire", erreur: "technique" };

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.data,
      password: motDePasse.data,
    });
    if (error !== null) {
      journaliser("admin.connexion_refusee", error.code);
      // Trop d'essais (limite de Supabase, par adresse IP) : ce n'est pas une information sur le compte
      return {
        etape: "formulaire",
        erreur: error.status === 429 ? "technique" : "identifiants",
      };
    }
  } catch {
    journaliser("admin.connexion_refusee", "exception");
    return { etape: "formulaire", erreur: "technique" };
  }

  const eglises = await findAdminChurchIds(supabase, community.id);
  if (eglises.length === 0) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { etape: "formulaire", erreur: "acces" };
  }
  return { etape: "connecte" };
}
