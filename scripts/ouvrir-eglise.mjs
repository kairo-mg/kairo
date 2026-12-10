#!/usr/bin/env node
// Lots R1 et 36 · Ouvrir une église : la communauté et sa première église (lot 36), le premier super admin (invitation)
// et le premier pasteur principal (décisions 19 et 21). Prévu en 0.2.0 sous le nom « admin:invite-first » (V02-09,
// V02-14). En 2027, la console le remplace (décision 20).
//
//   pnpm admin:ouvrir-eglise --aide
//
// Sécurité :
//   - La clé secrète vient de l'environnement du terminal (SUPABASE_SECRET_KEY), jamais d'un fichier du dépôt ; sans
//     elle, la base LOCALE. Elle n'est jamais affichée.
//   - Les fonctions de la base sont réservées à la clé secrète (create_community_with_first_church, set_community_logo,
//     create_first_invitation, designate_first_principal_pastor). Les deux dernières refusent si l'église a déjà un
//     super admin, ou un pasteur principal. La création d'une communauté est tout ou rien (une transaction).
//   - Le script affiche la cible et ce qu'il va faire, puis demande de retaper le nom de la cible.
//   - Le jeton de l'invitation n'est jamais stocké : la base ne reçoit que son empreinte ; le lien s'affiche une fois.
//   - Journalisé par la base (audit_log : déclencheurs de invitations et member_roles).
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import {
  AIDE,
  cheminLogo,
  empreinteJeton,
  entetes,
  genererJeton,
  lienInvitation,
  lireArguments,
  messageErreurBase,
  nomDeCible,
  preparerTheme,
  typeLogo,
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

// Le logo, lu et vérifié AVANT la confirmation : { octets, extension, type }
async function lireLogo(chemin) {
  const octets = await readFile(chemin).catch(() => null);
  if (octets === null) arreter("--logo : fichier introuvable ou illisible.");
  const type = typeLogo(chemin, octets.length);
  if ("erreur" in type) arreter(type.erreur);
  return { octets, ...type };
}

// Envoie le logo dans le compartiment « branding » (remplace le précédent du même type), puis enregistre son chemin
async function poserLogo(communaute, logo) {
  const chemin = cheminLogo(communaute, logo.extension);
  const reponse = await fetch(`${url}/storage/v1/object/branding/${chemin}`, {
    method: "POST",
    headers: {
      apikey: cle,
      Authorization: `Bearer ${cle}`,
      "Content-Type": logo.type,
      "x-upsert": "true",
    },
    body: logo.octets,
  });
  if (!reponse.ok) arreter(`Envoi du logo refusé par le stockage (HTTP ${reponse.status}).`);
  await rpc("set_community_logo", { p_community: communaute, p_logo_path: chemin });
}

if (demande.action === "creer-communaute") {
  let theme = { couleurPrincipale: null, theme: {} };
  if (demande.theme) {
    const texte = await readFile(demande.theme, "utf8").catch(() => null);
    if (texte === null) arreter("--theme : fichier introuvable ou illisible.");
    let objet;
    try {
      objet = JSON.parse(texte);
    } catch {
      arreter("--theme : le fichier n'est pas du JSON valide.");
    }
    theme = preparerTheme(objet);
    if ("erreur" in theme) arreter(theme.erreur);
  }
  const logo = demande.logo ? await lireLogo(demande.logo) : null;
  await confirmer(
    `Créer la communauté « ${demande.nomCommunaute} » (${demande.communaute}), domaine ${demande.domaine},\n` +
      `et sa première église « ${demande.nomEglise} » (${demande.eglise}) à ${demande.ville}, ${demande.pays}, ` +
      `fuseau ${demande.fuseau}, devise ${demande.devise}, langue ${demande.langue}.\n` +
      `Modules actifs : ${demande.modules.join(", ") || "aucun"}.\n` +
      `Thème : ${demande.theme ? `${Object.keys(theme.theme).length} rôles, couleur principale ${theme.couleurPrincipale ?? "par défaut"}` : "celui de Kaïro (par défaut)"}. ` +
      `Logo : ${logo ? `${logo.extension}, ${logo.octets.length} octets` : "aucun (à poser plus tard avec changer-logo)"}.`,
  );
  const cree = await rpc("create_community_with_first_church", {
    p_community_slug: demande.communaute,
    p_community_name: demande.nomCommunaute,
    p_host: demande.domaine,
    p_primary_color: theme.couleurPrincipale,
    p_theme: theme.theme,
    p_locale: demande.langue,
    p_enabled_modules: demande.modules,
    p_church_slug: demande.eglise,
    p_church_name: demande.nomEglise,
    p_city: demande.ville,
    p_country: demande.pays,
    p_timezone: demande.fuseau,
    p_currency: demande.devise,
  });
  if (logo) await poserLogo(cree.community_id, logo);
  console.log(
    `\nC'est fait.\n  Communauté : ${cree.community_id}\n  Église     : ${cree.church_id}\n\n` +
      `Gardez ces deux identifiants (Bitwarden, avec les accès de la production). Ensuite :\n` +
      `  pnpm admin:ouvrir-eglise inviter-super-admin --eglise ${cree.church_id} --courriel <adresse> --prenom <prénom> ` +
      `--nom <nom> --adresse https://${demande.domaine}` +
      (logo
        ? ""
        : `\n  pnpm admin:ouvrir-eglise changer-logo --communaute ${cree.community_id} --logo <fichier>`),
  );
} else if (demande.action === "changer-logo") {
  const logo = await lireLogo(demande.logo);
  await confirmer(
    `Remplacer le logo de la communauté ${demande.communaute} (${logo.extension}, ${logo.octets.length} octets).`,
  );
  await poserLogo(demande.communaute, logo);
  console.log(
    "\nLogo remplacé. Les appareils qui l'ont déjà affiché peuvent garder l'ancien quelques minutes (cache).",
  );
} else if (demande.action === "inviter-super-admin") {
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
