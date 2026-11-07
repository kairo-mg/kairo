#!/usr/bin/env node
// Capture d'un écran de l'application LANCÉE EN LOCAL, à la taille de sa référence, pour la comparer à l'œil
// avec la planche (voir .claude/skills/fidelite-maquette/SKILL.md).
//
//   pnpm dev      (dans un autre terminal)
//   pnpm capture:app -- --url http://vdh.localhost:3000/ --nom connexion --largeur 402 --hauteur 874
//   pnpm capture:app -- --url http://vdh.localhost:3000/ --nom connexion --verifier-360
//
// SÉCURITÉ : le script REFUSE de tourner si l'adresse n'est pas « localhost » ou « *.localhost ». Il ne visite
// jamais un site extérieur, même par une redirection, et il bloque les requêtes de fond vers l'extérieur.
// Il écrit seulement dans tmp/captures/ (dossier ignoré par Git).
//
// Il tourne dans l'image Docker de Playwright (même rendu que les références), avec le réseau de la machine
// pour joindre l'application.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { estSousRessourceLocale, estUrlLocale } from "./lib/hote-local.mjs";
import { juger, mesurerDansLaPage } from "./lib/verif-360.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const SORTIE = join(RACINE, "tmp", "captures");

function lire(nom, defaut) {
  const argument = process.argv.slice(2).find((a) => a.startsWith(`--${nom}=`));
  if (argument) return argument.slice(nom.length + 3);
  const position = process.argv.indexOf(`--${nom}`);
  const suivant = position >= 0 ? process.argv[position + 1] : undefined;
  return suivant !== undefined && !suivant.startsWith("--") ? suivant : defaut;
}
const present = (nom) => process.argv.includes(`--${nom}`);
function refuser(message) {
  console.error(`REFUSÉ : ${message}`);
  process.exit(2);
}

const adresse = lire("url");
const nom = lire("nom");
const largeur = Number(lire("largeur", "402"));
const hauteur = Number(lire("hauteur", "874"));
const verifier360 = present("verifier-360");

if (!adresse || !nom) {
  refuser(
    "usage : --url <adresse> --nom <nom> [--largeur 402] [--hauteur 874] [--verifier-360] [--plein]",
  );
}
if (!estUrlLocale(adresse)) {
  refuser(
    `« ${adresse} » n'est pas une adresse locale : seules localhost et *.localhost sont acceptées`,
  );
}
if (!/^[a-z0-9-]+$/.test(nom)) {
  refuser("le nom ne peut contenir que des lettres minuscules, des chiffres et des tirets");
}
if (
  !Number.isInteger(largeur) ||
  largeur < 200 ||
  largeur > 3000 ||
  !Number.isInteger(hauteur) ||
  hauteur < 200 ||
  hauteur > 5000
) {
  refuser("largeur (200 à 3000) et hauteur (200 à 5000) doivent être des nombres entiers");
}

const bloques = new Set();
// Dans Docker, localhost est le conteneur : KAIRO_PASSERELLE (posée par run-in-playwright.mjs) est le nom de la
// machine hôte. Chromium y redirige localhost et *.localhost, SANS changer l'en-tête Host (le proxy de l'application
// reconnaît toujours la communauté d'après vdh.localhost).
const passerelle = process.env.KAIRO_PASSERELLE;
const reglesResolution = passerelle
  ? [
      `--host-resolver-rules=MAP localhost ${passerelle}, MAP *.localhost ${passerelle}, MAP 127.0.0.1 ${passerelle}`,
    ]
  : [];
const navigateur = await chromium.launch({
  args: ["--hide-scrollbars", "--font-render-hinting=none", ...reglesResolution],
});
try {
  async function nouvellePage(largeurFenetre, hauteurFenetre) {
    const contexte = await navigateur.newContext({
      viewport: { width: largeurFenetre, height: hauteurFenetre },
      deviceScaleFactor: 1,
      isMobile: largeurFenetre <= 500, // un téléphone applique la balise « viewport » et le toucher
      hasTouch: largeurFenetre <= 500,
      colorScheme: "light",
      reducedMotion: "reduce",
      locale: "fr-CA",
      timezoneId: "America/Toronto",
    });
    // Rien ne sort de la machine : toute requête vers un autre hôte est refusée
    await contexte.route(/^https?:\/\//, (route) => {
      const cible = route.request().url();
      if (estSousRessourceLocale(cible)) return route.continue();
      bloques.add(new URL(cible).hostname);
      return route.abort();
    });
    const page = await contexte.newPage();
    // Une redirection ne doit pas nous emmener ailleurs
    page.on("framenavigated", (cadre) => {
      if (
        cadre === page.mainFrame() &&
        cadre.url() !== "about:blank" &&
        !estUrlLocale(cadre.url())
      ) {
        // Une navigation vers l'extérieur est bloquée par notre filtre : Chromium affiche alors sa page d'erreur
        const vers = cadre.url().startsWith("chrome-error:")
          ? "un site extérieur (bloqué)"
          : new URL(cadre.url()).hostname;
        console.error(
          `REFUSÉ : la page a tenté de rediriger vers une adresse non locale : ${vers}`,
        );
        process.exit(2);
      }
    });
    return page;
  }

  async function ouvrir(page) {
    await page.goto(adresse, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    if (!estUrlLocale(page.url())) refuser("la page finale n'est pas une adresse locale");
  }

  mkdirSync(SORTIE, { recursive: true });

  if (verifier360) {
    // Vérification à 360 px, sans référence : on mesure, on ne compare pas à une image
    const page = await nouvellePage(360, 800);
    await ouvrir(page);
    const mesures = await page.evaluate(mesurerDansLaPage);
    const problemes = juger(mesures, 360);
    writeFileSync(
      join(SORTIE, `${nom}-360.png`),
      await page.screenshot({ animations: "disabled", caret: "hide", scale: "css" }),
    );
    console.log(
      `Vérification à 360 px de ${adresse} : ${mesures.elements.length} éléments interactifs mesurés.`,
    );
    console.log(`Capture : tmp/captures/${nom}-360.png`);
    if (problemes.length > 0) {
      console.error(`ÉCHEC : ${problemes.length} problème(s)`);
      for (const p of problemes) console.error(`  - ${p}`);
      process.exitCode = 1;
    } else {
      console.log("OK : aucun débordement horizontal, aucun bouton coupé.");
    }
  } else {
    const page = await nouvellePage(largeur, hauteur);
    await ouvrir(page);
    const octets = await page.screenshot({
      fullPage: present("plein"),
      animations: "disabled",
      caret: "hide",
      scale: "css",
    });
    const fichier = join(SORTIE, `${nom}-${largeur}.png`);
    writeFileSync(fichier, octets);
    console.log(`Capture : tmp/captures/${nom}-${largeur}.png (${largeur} × ${hauteur})`);
  }
  if (bloques.size > 0)
    console.log(`Requêtes vers l'extérieur refusées : ${[...bloques].join(", ")}`);
} finally {
  await navigateur.close();
}
