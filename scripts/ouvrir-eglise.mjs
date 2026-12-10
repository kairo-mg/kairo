#!/usr/bin/env node
// Lot R1 · Ouvrir une église : le premier super admin (invitation) et le premier pasteur principal (décisions 19 et 21).
// Prévu en 0.2.0 sous le nom « admin:invite-first » (V02-09, V02-14). En 2027, la console le remplace (décision 20).
//
//   pnpm admin:ouvrir-eglise --aide
//
// Sécurité :
//   - La clé secrète vient de l'environnement du terminal (SUPABASE_SECRET_KEY), jamais d'un fichier du dépôt ; sans
//     elle, la base LOCALE. Elle n'est jamais affichée.
//   - Les deux fonctions de la base sont réservées à la clé secrète (create_first_invitation,
//     designate_first_principal_pastor) et refusent si l'église a déjà un super admin, ou un pasteur principal.
//   - Le script affiche la cible et ce qu'il va faire, puis demande de retaper le nom de la cible.
//   - Le jeton de l'invitation n'est jamais stocké : la base ne reçoit que son empreinte ; le lien s'affiche une fois.
//   - Journalisé par la base (audit_log : déclencheurs de invitations et member_roles).
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import {
  AIDE,
  empreinteJeton,
  entetes,
  genererJeton,
  lienInvitation,
  lireArguments,
  messageErreurBase,
  nomDeCible,
} from "./lib/ouvrir-eglise.mjs";
import { lireStatutSupabase } from "./lib/statut-supabase.mjs";

function arreter(message) {
  console.error(message);
  process.exit(1);
}

const argv = process.argv.slice(2);
if (argv.length === 0 || argv.includes("--aide") || argv.includes("--help")) {
  console.log(AIDE);
  process.exit(0);
}
const demande = lireArguments(argv);
if ("erreur" in demande) arreter(`${demande.erreur}\n\n${AIDE}`);

// La base : celle de l'environnement, sinon la base locale
function base() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SECRET_KEY;
  if (url || cle) {
    if (!url || !cle)
      arreter(
        "NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY vont ensemble : définissez les deux, ou aucune (base locale).",
      );
    if (!url.startsWith("https://") && nomDeCible(url) !== "local")
      arreter("NEXT_PUBLIC_SUPABASE_URL doit commencer par https://.");
    return { url: url.replace(/\/+$/, ""), cle };
  }
  const statut = spawnSync("pnpm", ["-s", "supabase", "status", "-o", "json"], {
    encoding: "utf8",
  });
  const local = lireStatutSupabase(statut.stdout ?? "");
  if (statut.status !== 0 || "erreur" in local || !local.secrete) {
    arreter(
      "Base locale introuvable (pnpm supabase start), et NEXT_PUBLIC_SUPABASE_URL n'est pas défini.",
    );
  }
  return { url: local.url, cle: local.secrete };
}

const { url, cle } = base();
const cible = nomDeCible(url);

async function rpc(fonction, corps) {
  const reponse = await fetch(`${url}/rest/v1/rpc/${fonction}`, {
    method: "POST",
    headers: entetes(cle),
    body: JSON.stringify(corps),
  });
  const json = await reponse.json().catch(() => null);
  if (!reponse.ok) arreter(messageErreurBase(reponse.status, json));
  return json;
}

async function confirmer(resume) {
  console.log(`\nCible : ${cible}\n${resume}\n`);
  const question = createInterface({ input: process.stdin, output: process.stdout });
  const reponse = await question.question(
    `Pour confirmer, tapez le nom de la cible (« ${cible} ») : `,
  );
  question.close();
  if (reponse.trim() !== cible) arreter("Non confirmé : rien n'a été fait.");
}

if (demande.action === "inviter-super-admin") {
  await confirmer(
    `Inviter ${demande.prenom} ${demande.nom} comme PREMIER super admin de l'église ${demande.eglise}, ` +
      `lien ouvert sur ${demande.adresse}.`,
  );
  const jeton = genererJeton();
  await rpc("create_first_invitation", {
    p_church: demande.eglise,
    p_email: demande.courriel,
    p_first_name: demande.prenom,
    p_last_name: demande.nom,
    p_token_hash: empreinteJeton(jeton),
  });
  console.log(
    `\nInvitation créée. Le lien ci-dessous ne s'affichera plus : envoyez-le à la personne, par un canal privé.\n` +
      `Valable 72 heures, utilisable une seule fois :\n\n  ${lienInvitation(demande.adresse, jeton)}\n\n` +
      `La personne y choisit son mot de passe (12 caractères au moins), configure la double authentification et garde ` +
      `ses 10 codes de secours.`,
  );
} else {
  // La fiche de la personne, dans la communauté de l'église : la base la revérifie (designate_first_principal_pastor)
  const reponse = await fetch(
    `${url}/rest/v1/persons?select=id,first_name,last_name,user_id&email=eq.${encodeURIComponent(demande.courriel)}`,
    { headers: entetes(cle) },
  );
  const fiches = await reponse.json().catch(() => null);
  if (!reponse.ok) arreter(messageErreurBase(reponse.status, fiches));
  if (!Array.isArray(fiches) || fiches.length === 0) {
    arreter(
      "Aucune fiche avec ce courriel. La personne s'inscrit d'abord (QR de l'entrée), ou l'accueil crée sa fiche.",
    );
  }
  if (fiches.length > 1) {
    arreter(
      "Plusieurs communautés ont une fiche avec ce courriel : ce cas n'est pas encore pris en charge par le script.",
    );
  }
  const [fiche] = fiches;
  await confirmer(
    `Nommer ${fiche.first_name} ${fiche.last_name} PREMIER pasteur principal de l'église ${demande.eglise}.` +
      (fiche.user_id
        ? ""
        : "\nAttention : cette fiche n'a pas encore de compte ; la personne devra en créer un."),
  );
  await rpc("designate_first_principal_pastor", { p_church: demande.eglise, p_person: fiche.id });
  console.log(
    `\nC'est fait : ${fiche.first_name} ${fiche.last_name} est pasteur principal. Pour ouvrir l'administration, il ` +
      `crée un mot de passe (Moi › Réglages), puis se connecte par /admin/connexion et configure la double ` +
      `authentification à la première connexion.`,
  );
}
