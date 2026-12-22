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
//   - Remplacement d'urgence (lot R8, décision 37) : la base tient les règles (contacts de confiance, 72 heures, deux
//     opérateurs, autre canal) ; le script avertit l'église par courriel à chaque étape et vérifie AVANT d'écrire que
//     l'envoi est possible (Resend, ou Mailpit en local).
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
import { avisRemplacement, dateLisible, preparerEnvoi } from "./lib/remplacement-urgence.mjs";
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
    return { url: url.replace(/\/+$/, ""), cle, mailpit: undefined };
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
  return { url: local.url, cle: local.secrete, mailpit: local.mailpit };
}

const { url, cle, mailpit } = base();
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

// La fiche d'une personne par son courriel, dans la communauté de l'église : par une fonction réservée à la clé
// secrète (person_by_email_for_church), jamais par la table (service_role n'a pas « select » sur persons en
// production). La base revérifie la communauté au moment d'écrire.
async function ficheParCourriel(eglise, courriel) {
  const fiches = await rpc("person_by_email_for_church", { p_church: eglise, p_email: courriel });
  if (!Array.isArray(fiches) || fiches.length === 0) {
    arreter(
      "Aucune fiche avec ce courriel dans la communauté de cette église. La personne s'inscrit d'abord (QR de l'entrée), ou l'accueil crée sa fiche.",
    );
  }
  if (fiches.length > 1) {
    arreter(
      "Plusieurs fiches de cette communauté ont ce courriel : ce cas n'est pas encore pris en charge par le script.",
    );
  }
  return fiches[0];
}

// Lot R8 · L'avis à l'église : à chaque destinataire de la base, un courriel. Rend le nombre d'envois refusés.
async function avertir(envoi, idDemande, etape, details) {
  const destinataires = await rpc("emergency_replacement_recipients", { p_request: idDemande });
  let refuses = 0;
  for (const d of destinataires) {
    const { subject, text } = avisRemplacement({ etape, ...details, prenom: d.first_name });
    const ok = await envoi({ to: d.email, subject, text }).catch(() => false);
    if (!ok) refuses += 1;
  }
  console.log(
    `Avis envoyé à ${destinataires.length - refuses} personne(s)` +
      (refuses
        ? ` ; ${refuses} envoi(s) refusé(s) : prévenez ces personnes par téléphone (etat-urgence).`
        : "."),
  );
}

// Une demande, résumée par la base (emergency_request_summary) : son rôle, les noms et la date d'application
async function lireDemande(idDemande) {
  const resume = await rpc("emergency_request_summary", { p_request: idDemande });
  if (!resume) arreter("Demande inconnue.");
  return resume;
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
} else if (demande.action === "nommer-pasteur-principal") {
  // La fiche de la personne, dans la communauté de l'église : la base la revérifie (designate_first_principal_pastor)
  const fiche = await ficheParCourriel(demande.eglise, demande.courriel);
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

// ---------------------------------------------------------------------------
// Lot R8 · Remplacement d'urgence (décision 37). La base tient les règles ; le script avertit l'église.
// ---------------------------------------------------------------------------
if (demande.action === "ajouter-contact-confiance") {
  const fiche = await ficheParCourriel(demande.eglise, demande.courriel);
  await confirmer(
    `Ajouter ${fiche.first_name} ${fiche.last_name} comme contact de confiance de l'église ${demande.eglise} ` +
      `(« ${demande.note} »), d'après la demande écrite de l'église.`,
  );
  const id = await rpc("add_trusted_contact", {
    p_church: demande.eglise,
    p_person: fiche.id,
    p_note: demande.note,
    p_added_by: demande.operateur,
  });
  console.log(`\nContact de confiance ajouté : ${id}`);
} else if (demande.action === "retirer-contact-confiance") {
  await confirmer(`Retirer le contact de confiance ${demande.contact}.`);
  await rpc("archive_trusted_contact", {
    p_contact: demande.contact,
    p_archived_by: demande.operateur,
  });
  console.log("\nContact de confiance retiré (archivé).");
} else if (demande.action === "etat-urgence") {
  const etat = await rpc("emergency_overview", { p_church: demande.eglise });
  console.log(`\nContacts de confiance (${etat.contacts.length}) :`);
  for (const c of etat.contacts) {
    console.log(
      `  ${c.id}  ${c.first_name} ${c.last_name} · ${c.phone ?? "sans téléphone"} · ${c.email ?? "sans courriel"} · ${c.note}`,
    );
  }
  console.log(`\nDemandes (${etat.requests.length}) :`);
  for (const r of etat.requests) {
    const statut = r.applied_at
      ? "appliquée"
      : r.cancelled_at
        ? "annulée"
        : r.confirmed_at
          ? `confirmée par ${r.confirmed_by}, applicable le ${dateLisible(r.effective_after)}`
          : `à confirmer, applicable au plus tôt le ${dateLisible(r.effective_after)}`;
    console.log(
      `  ${r.id}  ${r.role} : ${r.outgoing} → ${r.incoming} · demandée par ${r.requested_by} · ${statut}`,
    );
  }
} else if (demande.action === "demander-remplacement") {
  const envoi = preparerEnvoi(process.env, mailpit);
  if ("erreur" in envoi) arreter(envoi.erreur);
  const sortant = await ficheParCourriel(demande.eglise, demande.sortant);
  const entrant = await ficheParCourriel(demande.eglise, demande.entrant);
  await confirmer(
    `DEMANDE DE REMPLACEMENT D'URGENCE dans l'église ${demande.eglise} : le rôle ${demande.role} de ` +
      `${sortant.first_name} ${sortant.last_name} irait à ${entrant.first_name} ${entrant.last_name}.\n` +
      `Motif : ${demande.motif}\nL'église sera avertie par courriel. Applicable dans 72 heures, après confirmation ` +
      `par un contact de confiance, signée par un autre opérateur.`,
  );
  const id = await rpc("request_emergency_replacement", {
    p_church: demande.eglise,
    p_role: demande.role,
    p_outgoing_person: sortant.id,
    p_incoming_person: entrant.id,
    p_reason: demande.motif,
    p_requested_by: demande.operateur,
  });
  const resume = await lireDemande(id);
  console.log(
    `\nDemande enregistrée : ${id}\nApplicable au plus tôt le ${dateLisible(resume.effective_after)}.`,
  );
  await avertir(envoi.envoi, id, "demande", {
    role: resume.role,
    sortant: resume.outgoing,
    entrant: resume.incoming,
    applicableLe: dateLisible(resume.effective_after),
  });
  console.log(
    "Ensuite : un AUTRE opérateur appelle un contact de confiance (etat-urgence), puis confirmer-remplacement.",
  );
} else if (demande.action === "confirmer-remplacement") {
  const resume = await lireDemande(demande.demande);
  await confirmer(
    `Confirmer la demande ${demande.demande} (${resume.role} : ${resume.outgoing} → ${resume.incoming}), ` +
      `confirmée par le contact ${demande.contact} (${demande.canal}). Vous n'êtes pas ${resume.requested_by}.`,
  );
  await rpc("confirm_emergency_replacement", {
    p_request: demande.demande,
    p_contact: demande.contact,
    p_channel: demande.canal,
    p_confirmed_by: demande.operateur,
  });
  console.log(
    `\nDemande confirmée. Applicable à partir du ${dateLisible(resume.effective_after)} (appliquer-remplacement).`,
  );
} else if (demande.action === "annuler-remplacement") {
  const envoi = preparerEnvoi(process.env, mailpit);
  if ("erreur" in envoi) arreter(envoi.erreur);
  const resume = await lireDemande(demande.demande);
  await confirmer(
    `Annuler la demande ${demande.demande} (${resume.role} : ${resume.outgoing} → ${resume.incoming}).`,
  );
  await rpc("cancel_emergency_replacement", {
    p_request: demande.demande,
    p_cancelled_by: demande.operateur,
    p_reason: demande.motif,
  });
  console.log("\nDemande annulée.");
  await avertir(envoi.envoi, demande.demande, "annulation", {
    role: resume.role,
    sortant: resume.outgoing,
    entrant: resume.incoming,
  });
} else if (demande.action === "appliquer-remplacement") {
  const envoi = preparerEnvoi(process.env, mailpit);
  if ("erreur" in envoi) arreter(envoi.erreur);
  const resume = await lireDemande(demande.demande);
  await confirmer(
    `APPLIQUER la demande ${demande.demande} : ${resume.outgoing} perd le rôle ${resume.role} (archivé), ` +
      `${resume.incoming} le reçoit.`,
  );
  const resultat = await rpc("apply_emergency_replacement", {
    p_request: demande.demande,
    p_applied_by: demande.operateur,
  });
  console.log(`\nRemplacement appliqué. Nouveau rôle : ${resultat.new_role_id}`);
  if (resultat.grants_to_review.length > 0) {
    console.log(
      `${resultat.grants_to_review.length} accès particulier(s) donné(s) par l'ancien titulaire, à revoir par le ` +
        `pasteur principal (Administration › Accès particuliers) :`,
    );
    for (const g of resultat.grants_to_review)
      console.log(`  ${g.grant_id} · ${g.scope} · depuis le ${dateLisible(g.granted_at)}`);
  }
  await avertir(envoi.envoi, demande.demande, "application", {
    role: resume.role,
    sortant: resume.outgoing,
    entrant: resume.incoming,
  });
}
