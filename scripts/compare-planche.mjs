#!/usr/bin/env node
// Socle de la planche (3 décembre 2026) · Mesurer l'écart entre un écran de l'application et sa référence de la
// planche v1.6, AU PIXEL : même contenu (communauté de démonstration planche.localhost, seeds/planche-*.sql), même
// taille, même navigateur et mêmes polices que les références (image Docker de Playwright).
//
//   pnpm db:reset && pnpm build && pnpm start     (l'application sur le port 3000, Supabase local lancé)
//   pnpm compare:planche -- --ecran accueil
//   pnpm compare:planche -- --ecran tableau --compte admin-planche@test.local
//   pnpm compare:planche -- --ecran accueil --max 0.02     (sort en erreur au-delà de 2 % d'écart)
//
// Écrit dans tmp/planche/ (ignoré par Git) : <ecran>-reference.png, <ecran>-application.png et <ecran>-ecarts.png
// (en rouge ce qui diffère). Les écrans, leur adresse et leurs masques : scripts/planche/ecrans.json.
//
// Le matériel simulé n'est pas comparé : barre d'état, île et indicateur du bas d'un téléphone (masques), barre de
// fenêtre d'un ordinateur (la référence est recadrée dessous). Sur téléphone, les zones sûres d'un iPhone (haut 54 px,
// bas 34 px) sont simulées dans la page, comme dans le cadre de la planche.
//
// SÉCURITÉ : comme capture-app, seulement localhost et *.localhost ; toute autre requête est bloquée. Comptes et
// codes : ceux, fictifs, des données de test locales.
import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MASQUES_TELEPHONE, comparerPixels } from "./lib/comparer-png.mjs";
import { estSousRessourceLocale } from "./lib/hote-local.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const SORTIE = join(RACINE, "tmp", "planche");
const REFERENCES = join(RACINE, "docs/design/reference");
const ECRANS = JSON.parse(readFileSync(join(RACINE, "scripts/planche/ecrans.json"), "utf8"));
const MANIFESTE = JSON.parse(readFileSync(join(REFERENCES, "manifeste.json"), "utf8"));
// Le décodeur PNG de Playwright (pngjs) : aucune dépendance ajoutée
const exiger = createRequire(createRequire(import.meta.url).resolve("@playwright/test"));
const { PNG } = exiger("playwright-core/lib/utilsBundle");

const BASE = "http://planche.localhost:3000";
const COMPTES = { fidele: "grace-planche@test.local", admin: "admin-planche@test.local" };
const MOT_DE_PASSE_TEST = "mot-de-passe-de-test-local";
const CLE_TOTP_TEST = "KAIROTESTLOCALKAIROTESTLOCALKAIR";
// Connexion « qr » : le scan du QR de l'entrée de l'église de démonstration. Le jeton se calcule comme dans
// packages/core/src/qr.ts (HMAC-SHA-256 en base64url, 32 caractères, fenêtre de 30 s), avec la clé de TEST locale de
// scripts/with-supabase-env.mjs : jamais une clé de préproduction ou de production.
const CLE_QR_TEST = "kairo-local-qr-secret-de-test-0123456789";
const QR_PLANCHE = {
  communaute: "0a0f1a00-0000-4000-8000-000000000001",
  eglise: "saint-hyacinthe-planche",
};
const jetonQr = () =>
  createHmac("sha256", CLE_QR_TEST)
    .update(`qr:${QR_PLANCHE.communaute}:${QR_PLANCHE.eglise}:${Math.floor(Date.now() / 30000)}`)
    .digest("base64url")
    .slice(0, 32);
// Barre de fenêtre (40 px) et contour (1 px) d'un écran d'ordinateur dans la planche (.win, .winbar)
const FENETRE = { haut: 41, cote: 1, bas: 1 };
// Zones sûres simulées sur téléphone (cadre de la planche : barre d'état de 54 px, indicateur du bas)
const ZONES_SURES = ".pt-safe{padding-top:54px!important}.pb-safe{padding-bottom:34px!important}";

function lire(nom, defaut) {
  const position = process.argv.indexOf(`--${nom}`);
  const suivant = position >= 0 ? process.argv[position + 1] : undefined;
  return suivant !== undefined && !suivant.startsWith("--") ? suivant : defaut;
}
function refuser(message) {
  console.error(`REFUSÉ : ${message}`);
  process.exit(2);
}

const ecran = lire("ecran");
if (!ecran || !/^[a-z0-9-]+$/.test(ecran)) refuser("usage : --ecran <identifiant de la planche>");
const config = ECRANS[ecran];
if (!config) refuser(`« ${ecran} » n'est pas dans scripts/planche/ecrans.json`);
const reference = MANIFESTE.ecrans.find((e) => e.id === ecran);
if (!reference)
  refuser(`« ${ecran} » n'a pas de référence dans docs/design/reference/manifeste.json`);
// Lot V2 : un écran peut désigner son compte (« compte » dans ecrans.json), comme le registre des dons du trésorier
const compte = lire("compte", config.compte ?? COMPTES[config.connexion]);
const seuil = Number(lire("seuil", "32"));
const maximum = lire("max") === undefined ? undefined : Number(lire("max"));

// Le code TOTP de test (même calcul que apps/web/e2e/totp.ts)
function codeTotp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const octets = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    octets.push(Number.parseInt(bits.slice(i, i + 8), 2));
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30)));
  const hmac = createHmac("sha1", Buffer.from(octets)).update(compteur).digest();
  const decalage = hmac[hmac.length - 1] & 0xf;
  return ((hmac.readUInt32BE(decalage) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

// Dans Docker, la machine hôte (application, Mailpit) s'appelle KAIRO_PASSERELLE (run-in-playwright.mjs)
const passerelle = process.env.KAIRO_PASSERELLE;
const MAILPIT = `http://${passerelle ?? "127.0.0.1"}:54324/api/v1`;
async function codeRecu(adresse, depuis) {
  for (let essai = 0; essai < 30; essai++) {
    const liste = await (await fetch(`${MAILPIT}/messages`)).json();
    for (const m of liste.messages.filter(
      (m) => m.To.some((d) => d.Address === adresse) && Date.parse(m.Created) >= depuis - 1000,
    )) {
      const detail = await (await fetch(`${MAILPIT}/message/${m.ID}`)).json();
      const code = /\b(\d{6})\b/.exec(detail.Text)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Aucun code de connexion reçu par ${adresse} (Mailpit)`);
}

const telephone = reference.appareil === "phone";
const ordinateur = reference.appareil === "desktop";
const largeur = ordinateur ? reference.largeur - 2 * FENETRE.cote : reference.largeur;
const hauteur = ordinateur ? reference.hauteur - FENETRE.haut - FENETRE.bas : reference.hauteur;

const navigateur = await chromium.launch({
  args: [
    "--hide-scrollbars",
    "--font-render-hinting=none",
    ...(passerelle
      ? [
          `--host-resolver-rules=MAP localhost ${passerelle}, MAP *.localhost ${passerelle}, MAP 127.0.0.1 ${passerelle}`,
        ]
      : []),
  ],
});
try {
  const contexte = await navigateur.newContext({
    viewport: { width: largeur, height: hauteur },
    deviceScaleFactor: 1,
    isMobile: telephone,
    hasTouch: telephone,
    colorScheme: "light",
    reducedMotion: "reduce",
    locale: "fr-CA",
    timezoneId: "America/Toronto",
  });
  const bloques = new Set();
  await contexte.route(/^https?:\/\//, (route) => {
    const cible = route.request().url();
    if (estSousRessourceLocale(cible)) return route.continue();
    bloques.add(new URL(cible).hostname);
    return route.abort();
  });
  // La visite guidée est déjà vue : sa carte ne se pose pas sur l'écran
  await contexte.addInitScript(() => {
    try {
      localStorage.setItem("kairo.visite.fidele.v1", "1");
      localStorage.setItem("kairo.visite.admin.v1", "1");
    } catch {
      // pas de stockage sur about:blank
    }
  });
  const page = await contexte.newPage();

  if (config.connexion === "fidele") {
    await page.goto(`${BASE}/connexion`);
    const depuis = Date.now();
    await page.getByLabel("Courriel", { exact: true }).fill(compte);
    await page.getByRole("button", { name: "Recevoir mon code", exact: true }).click();
    await page.getByLabel("Code de connexion").fill(await codeRecu(compte, depuis));
    await page.getByRole("button", { name: "Me connecter", exact: true }).click();
    await page.waitForURL(`${BASE}/`);
  } else if (config.connexion === "admin") {
    await page.goto(`${BASE}/admin/connexion`);
    await page.locator('form[data-pret="oui"]').waitFor();
    await page.getByLabel("Courriel").fill(compte);
    await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE_TEST);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await page.getByLabel("Code", { exact: true }).fill(codeTotp(CLE_TOTP_TEST));
    await page.getByRole("button", { name: "Vérifier" }).click();
    await page.waitForURL(`${BASE}/admin`);
  } else if (config.connexion === "qr") {
    await page.goto(`${BASE}/c/${QR_PLANCHE.eglise}?t=${jetonQr()}`);
    await page.waitForURL(`${BASE}/entree`);
  }

  await page.goto(`${BASE}${config.route}`, { waitUntil: "networkidle" });
  if (telephone) await page.addStyleTag({ content: ZONES_SURES });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const captureApplication = await page.screenshot({
    animations: "disabled",
    caret: "hide",
    fullPage: ordinateur,
    clip: ordinateur ? { x: 0, y: 0, width: largeur, height: hauteur } : undefined,
  });

  // La référence, recadrée sous la barre de fenêtre pour un ordinateur
  const ref = PNG.sync.read(readFileSync(join(REFERENCES, `${ecran}.png`)));
  const app = PNG.sync.read(captureApplication);
  const recadrer = (image, x0, y0) => {
    const sortie = new Uint8Array(largeur * hauteur * 4);
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const source = ((y + y0) * image.width + (x + x0)) * 4;
        const cible = (y * largeur + x) * 4;
        if (y + y0 < image.height && x + x0 < image.width)
          sortie.set(image.data.subarray(source, source + 4), cible);
        else sortie.set([255, 0, 255, 255], cible); // hors de l'image : magenta, compté comme différent
      }
    }
    return sortie;
  };
  const pixelsReference = ordinateur
    ? recadrer(ref, FENETRE.cote, FENETRE.haut)
    : recadrer(ref, 0, 0);
  const pixelsApplication = recadrer(app, 0, 0);
  const masques = [...(telephone ? MASQUES_TELEPHONE : []), ...(config.masques ?? [])];
  const resultat = comparerPixels(pixelsReference, pixelsApplication, {
    largeur,
    hauteur,
    masques,
    seuil,
  });

  mkdirSync(SORTIE, { recursive: true });
  const ecrire = (nom, pixels) => {
    const png = new PNG({ width: largeur, height: hauteur });
    png.data = Buffer.from(pixels);
    writeFileSync(join(SORTIE, `${ecran}-${nom}.png`), PNG.sync.write(png));
  };
  ecrire("reference", pixelsReference);
  ecrire("application", pixelsApplication);
  ecrire("ecarts", resultat.diff);

  const pourcent = (resultat.ratio * 100).toFixed(2);
  console.log(
    `${ecran} (${reference.appareil}, ${largeur} × ${hauteur}) : ${pourcent} % de pixels différents` +
      ` (${resultat.differents} sur ${resultat.total}), fidélité ${(100 - resultat.ratio * 100).toFixed(2)} %`,
  );
  console.log(`Images : tmp/planche/${ecran}-reference.png, -application.png, -ecarts.png`);
  if (bloques.size > 0)
    console.log(`Requêtes bloquées (hors de la machine) : ${[...bloques].join(", ")}`);
  if (maximum !== undefined && resultat.ratio > maximum) {
    console.error(`ÉCART TROP GRAND : ${pourcent} % > ${(maximum * 100).toFixed(2)} %`);
    process.exitCode = 1;
  }
} finally {
  await navigateur.close();
}
