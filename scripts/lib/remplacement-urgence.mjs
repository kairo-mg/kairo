// Lot R8 · Remplacement d'urgence du pasteur principal ou d'un super admin (décision 37) : la logique des actions du
// script d'ouverture (scripts/ouvrir-eglise.mjs), sans réseau ni base. Lecture des arguments, textes des avis,
// envoi d'un courriel (Resend, ou Mailpit en local). Testée par remplacement-urgence.test.mjs.
//
// Jamais une clé, un jeton ou un courriel dans un message d'erreur : seulement ce qui ne va pas.

export const ACTIONS_URGENCE = [
  "ajouter-contact-confiance",
  "retirer-contact-confiance",
  "etat-urgence",
  "demander-remplacement",
  "confirmer-remplacement",
  "annuler-remplacement",
  "appliquer-remplacement",
];

// Le rôle tel qu'on le tape, et tel que la base l'attend (emergency_replacements.role)
export const ROLES = { "pasteur-principal": "principal_pastor", "super-admin": "super_admin" };
const NOMS_ROLES = { principal_pastor: "pasteur principal", super_admin: "super admin" };
// Les canaux acceptés pour la confirmation : jamais le courriel (mesure 2 du bris de glace)
export const CANAUX = ["telephone", "en_personne", "visio"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COURRIEL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const ATTENDUS = {
  "ajouter-contact-confiance": ["eglise", "courriel", "note", "operateur"],
  "retirer-contact-confiance": ["contact", "operateur"],
  "etat-urgence": ["eglise"],
  "demander-remplacement": ["eglise", "role", "sortant", "entrant", "motif", "operateur"],
  "confirmer-remplacement": ["demande", "contact", "canal", "operateur"],
  "annuler-remplacement": ["demande", "motif", "operateur"],
  "appliquer-remplacement": ["demande", "operateur"],
};
const IDENTIFIANTS = ["eglise", "contact", "demande"];
const COURRIELS = ["courriel", "sortant", "entrant"];
// Les longueurs des contraintes de la base (note, motif, opérateur)
const LONGUEURS = { note: [3, 200], operateur: [2, 100] };

// valeurs : les arguments déjà lus (--cle valeur). Rend la demande, ou { erreur }.
export function lireUrgence(action, valeurs) {
  const attendus = ATTENDUS[action];
  for (const cle of Object.keys(valeurs)) {
    if (!attendus.includes(cle)) return { erreur: `Argument inattendu : --${cle}.` };
  }
  for (const cle of attendus) {
    if (!valeurs[cle]) return { erreur: `Argument manquant : --${cle}.` };
  }
  const resultat = { action };
  for (const cle of attendus) {
    const valeur = valeurs[cle];
    if (IDENTIFIANTS.includes(cle)) {
      if (!UUID.test(valeur)) return { erreur: `--${cle} doit être un identifiant (UUID).` };
      resultat[cle] = valeur.toLowerCase();
    } else if (COURRIELS.includes(cle)) {
      const courriel = valeur.toLowerCase();
      if (!COURRIEL.test(courriel) || courriel.length > 254)
        return { erreur: `--${cle} n'est pas une adresse valide.` };
      resultat[cle] = courriel;
    } else if (cle === "role") {
      if (!(valeur in ROLES)) return { erreur: "--role : pasteur-principal ou super-admin." };
      resultat.role = ROLES[valeur];
    } else if (cle === "canal") {
      if (!CANAUX.includes(valeur))
        return { erreur: `--canal : ${CANAUX.join(", ")} (jamais le courriel).` };
      resultat.canal = valeur;
    } else if (cle === "motif") {
      // Demande : 10 à 1 000 caractères ; annulation : 3 à 500 (les contraintes de la base)
      const [min, max] = action === "demander-remplacement" ? [10, 1000] : [3, 500];
      if (valeur.length < min || valeur.length > max)
        return { erreur: `--motif : de ${min} à ${max} caractères.` };
      resultat.motif = valeur;
    } else {
      const [min, max] = LONGUEURS[cle];
      if (valeur.length < min || valeur.length > max)
        return { erreur: `--${cle} : de ${min} à ${max} caractères.` };
      resultat[cle] = valeur;
    }
  }
  if (resultat.sortant && resultat.sortant === resultat.entrant)
    return { erreur: "--sortant et --entrant : deux personnes différentes." };
  return resultat;
}

// Une date de la base, lisible par l'opérateur et par l'église (fuseau de l'église pilote par défaut)
export function dateLisible(iso, fuseau = "America/Toronto") {
  return new Intl.DateTimeFormat("fr-CA", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: fuseau,
  }).format(new Date(iso));
}

// L'avis envoyé à chaque destinataire. etape : « demande », « annulation » ou « application ».
// Le motif n'est écrit qu'aux responsables, aux contacts de confiance et à la personne remplacée : c'est à eux de
// pouvoir dire « c'est faux ».
export function avisRemplacement({ etape, role, sortant, entrant, applicableLe, prenom }) {
  const nomRole = NOMS_ROLES[role];
  const bonjour = `Bonjour ${prenom},`;
  const signature =
    "L'équipe Kaïro\n\nCe message est envoyé à la personne remplacée, à la personne qui reçoit le rôle, au pasteur " +
    "principal, aux super admins et aux contacts de confiance de l'église.";
  if (etape === "demande") {
    return {
      subject: `Demande de remplacement du ${nomRole} de votre église`,
      text:
        `${bonjour}\n\nL'équipe Kaïro a reçu une demande de remplacement d'urgence : le rôle de ${nomRole} de ` +
        `${sortant} serait confié à ${entrant}, parce que la personne n'est plus joignable.\n\n` +
        `Rien ne change avant le ${applicableLe}, et seulement après confirmation par un contact de confiance de ` +
        `l'église, par téléphone, en personne ou en visio.\n\n` +
        `Si cette demande vous surprend, ou si ${sortant} est joignable, répondez à ce courriel ou appelez l'équipe ` +
        `Kaïro : la demande sera annulée.\n\n${signature}`,
    };
  }
  if (etape === "annulation") {
    return {
      subject: `Demande de remplacement du ${nomRole} annulée`,
      text:
        `${bonjour}\n\nLa demande de remplacement du ${nomRole} (${sortant}, au profit de ${entrant}) est annulée. ` +
        `Rien n'a changé dans votre église.\n\n${signature}`,
    };
  }
  return {
    subject: `Le rôle de ${nomRole} de votre église a été remplacé`,
    text:
      `${bonjour}\n\n${entrant} est maintenant ${nomRole} de votre église, à la place de ${sortant}, après la ` +
      `confirmation d'un contact de confiance et le délai de 72 heures.\n\n` +
      (role === "principal_pastor"
        ? `${entrant} doit revoir les accès particuliers (notes pastorales, dons nominatifs) donnés par ` +
          `${sortant} : Administration › Accès particuliers.\n\n`
        : "") +
      signature,
  };
}

function estLocale(adresse) {
  try {
    const { hostname, protocol } = new URL(adresse);
    return (
      (protocol === "http:" || protocol === "https:") &&
      (hostname === "127.0.0.1" || hostname === "localhost")
    );
  } catch {
    return false;
  }
}

// Mêmes règles que apps/web/lib/email.ts : Resend si RESEND_API_KEY (avec EMAIL_FROM), sinon Mailpit seulement s'il
// est local. Rend { envoi(courriel) } ou { erreur } AVANT toute action : on n'écrit rien dans la base si l'église ne
// peut pas être avertie.
export function preparerEnvoi(env, mailpitLocal, envoyer = (url, init) => fetch(url, init)) {
  const expediteur = env.EMAIL_FROM;
  if (env.RESEND_API_KEY) {
    if (!expediteur)
      return { erreur: "EMAIL_FROM manque : l'église ne pourrait pas être avertie." };
    return {
      envoi: async ({ to, subject, text }) => {
        const reponse = await envoyer("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ from: expediteur, to: [to], subject, text }),
        });
        return reponse.ok;
      },
    };
  }
  if (mailpitLocal && estLocale(mailpitLocal)) {
    return {
      envoi: async ({ to, subject, text }) => {
        const reponse = await envoyer(`${mailpitLocal.replace(/\/+$/, "")}/api/v1/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            From: { Email: expediteur ?? "kairo@localhost.test" },
            To: [{ Email: to }],
            Subject: subject,
            Text: text,
          }),
        });
        return reponse.ok;
      },
    };
  }
  return {
    erreur:
      "RESEND_API_KEY et EMAIL_FROM manquent : l'église ne pourrait pas être avertie (base distante sans Resend).",
  };
}
