#!/usr/bin/env node
// Capture de référence de la planche de maquettes v1.6 : un PNG par écran, à la largeur NATIVE de l'écran
// (téléphone 402 px, tablette, fenêtre d'ordinateur 1320 px), avec les valeurs de la charte de Vases d'honneur.
//
// Ne se lance PAS directement : il faut passer par l'image Docker de Playwright (même rendu partout), sans réseau.
//   pnpm capture:planche                  -> écrit docs/design/reference/<ecran>.png et manifeste.json
//   pnpm capture:planche -- --verifier    -> refait les captures et les compare au manifeste (rien n'est écrit)
//   pnpm capture:planche -- --contraste   -> audit de contraste AA, avant et après le correctif de la charte
//   pnpm capture:planche -- --ecrans=accueil,tableau   -> seulement ces écrans
//
// La planche fait foi pour la MISE EN PAGE ; la charte pour les COULEURS et les POLICES (décision 21).
// Les références sont donc « planche + charte ». Le correctif est documenté dans docs/design/reference/LISEZ-MOI.md.
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { melanger, rapportContraste, seuilAA } from "./lib/contraste.mjs";
import { dimensionsPng } from "./lib/png.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLANCHE = join(RACINE, "docs/design/planche-interne-v1.6.html");
const DOSSIER_REFERENCES = join(RACINE, "docs/design/reference");
const MANIFESTE = join(DOSSIER_REFERENCES, "manifeste.json");
const POLICE = join(RACINE, "apps/web/app/fonts/montserrat/montserrat-latin-wght-normal.woff2");
// Socle de la planche (décision 31) : la police des citations (--f-serif), le même fichier que l'application
const POLICE_CITATION = join(
  RACINE,
  "apps/web/app/fonts/source-serif-4/source-serif-4-latin-wght-normal.woff2",
);

// Le correctif de la charte : seules ces cinq variables de la planche ont un équivalent dans la charte.
// Les teintes dérivées (--a-teal-d, --a-teal-n, --a-teal-l, les gris) n'en ont pas : on les laisse telles quelles.
// « ligne » renvoie à la ligne de docs/design/CHARTE-VASES-D-HONNEUR.md qui donne la valeur de la charte.
export const CORRECTIF = [
  {
    variable: "--a-teal",
    planche: "#00726B",
    charte: "#006C69",
    ligne: 20,
    role: "brand-primary (vert principal)",
  },
  {
    variable: "--accent",
    planche: "#00726B",
    charte: "#006C69",
    ligne: 20,
    role: "brand-primary (accent de la planche)",
  },
  {
    variable: "--a-gold",
    planche: "#D1AE24",
    charte: "#CEAD1E",
    ligne: 23,
    role: "brand-secondary (doré)",
  },
  {
    variable: "--a-red",
    planche: "#B3202C",
    charte: "#B01E29",
    ligne: 34,
    role: "rouge pourpre (rouge du logo)",
  },
  {
    variable: "--f-body",
    planche: "Inter",
    charte: "Montserrat",
    ligne: 62,
    role: "police du texte web",
  },
];

const PILE_POLICE = "'Montserrat', system-ui, -apple-system, 'Segoe UI', sans-serif";
const valeurCss = (c) => (c.variable === "--f-body" ? PILE_POLICE : c.charte);

// Largeur de la fenêtre du navigateur de capture : assez large pour que la planche n'applique AUCUN zoom
// de réduction (elle réduit les écrans quand leur conteneur est plus étroit que leur taille native)
const VIEWPORT = { width: 1400, height: 1300 };

// L'élément à capturer pour chaque type d'appareil : l'écran lui-même, sans le cadre de l'appareil
const ELEMENT = { phone: ".screen", tablet: ".tscreen", desktop: ".win" };

const options = process.argv.slice(2);
const aVerifier = options.includes("--verifier");
const aContraste = options.includes("--contraste");
const filtre = options
  .find((o) => o.startsWith("--ecrans="))
  ?.slice("--ecrans=".length)
  .split(",");

const policeBase64 = readFileSync(POLICE).toString("base64");
const policeCitationBase64 = readFileSync(POLICE_CITATION).toString("base64");
const cssPolice = `@font-face{font-family:'Montserrat';font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${policeBase64}) format('woff2');}@font-face{font-family:'Source Serif 4';font-style:normal;font-weight:200 900;font-display:block;src:url(data:font/woff2;base64,${policeCitationBase64}) format('woff2');}`;
const cssCorrectif = `:root,:root[data-theme]{${CORRECTIF.map((c) => `${c.variable}:${valeurCss(c)}`).join(";")}}`;

const empreinte = (octets) => createHash("sha256").update(octets).digest("hex");

async function ouvrirPage(navigateur, hotesBloques) {
  const contexte = await navigateur.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: "light", // l'application n'a pas de mode sombre ; celui de la planche ne concerne que la planche
    reducedMotion: "reduce",
    locale: "fr-CA",
    timezoneId: "America/Toronto",
  });
  // La planche demande ses polices à Google : on répond avec le fichier du dépôt, et on refuse tout le reste.
  await contexte.route(/^https?:\/\//, (route) => {
    const { hostname } = new URL(route.request().url());
    if (hostname === "fonts.googleapis.com") {
      return route.fulfill({ status: 200, contentType: "text/css", body: cssPolice });
    }
    hotesBloques.add(hostname);
    return route.abort();
  });
  const page = await contexte.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  return { page, erreurs };
}

async function listerEcrans(page) {
  await page.goto(pathToFileURL(PLANCHE).href);
  const ecrans = await page.evaluate(() => SCREENS.map((s) => ({ id: s.id, appareil: s.dev })));
  if (ecrans.length === 0)
    throw new Error("La planche ne contient aucun écran : sa structure a changé");
  return filtre ? ecrans.filter((e) => filtre.includes(e.id)) : ecrans;
}

async function preparerEcran(page, ecran, corriger) {
  // On repart d'une page vide : changer seulement le « # » ne recharge pas la planche, qui garderait l'écran
  // précédent (et l'état de la démonstration avec lui)
  await page.goto("about:blank");
  await page.goto(`${pathToFileURL(PLANCHE).href}#${ecran.id}`);
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "light";
  });
  if (corriger) await page.addStyleTag({ content: cssCorrectif });
  const affiche = await page.evaluate(() => S.screen);
  if (affiche !== ecran.id)
    throw new Error(`Écran demandé « ${ecran.id} », écran affiché « ${affiche} »`);
  const selecteur = ELEMENT[ecran.appareil];
  if (!selecteur) throw new Error(`Appareil inconnu pour ${ecran.id} : ${ecran.appareil}`);
  const element = page.locator(selecteur).first();
  await element.waitFor({ state: "visible" });
  // La police doit être réellement chargée : sinon la référence montrerait une police de secours
  await page.evaluate(() => document.fonts.ready);
  // document.fonts.check répond « vrai » quand aucune police de ce nom n'est déclarée : on exige donc une police
  // Montserrat déclarée ET chargée
  const montserratChargee = await page.evaluate(() =>
    [...document.fonts].some(
      (police) => police.family.replaceAll("'", "") === "Montserrat" && police.status === "loaded",
    ),
  );
  if (corriger && !montserratChargee) {
    throw new Error("Montserrat n'est pas chargée : la référence serait fausse");
  }
  // Aucun zoom de réduction : sinon l'écran ne serait pas à sa taille native
  const zoom = await page.evaluate(() =>
    [...document.querySelectorAll("[data-fit]")]
      .map((el) => el.style.zoom)
      .find((z) => z && z !== "1"),
  );
  if (zoom)
    throw new Error(
      `La planche a réduit « ${ecran.id} » (zoom ${zoom}) : fenêtre de capture trop étroite`,
    );
  return element;
}

// Capture l'élément à sa taille ENTIÈRE (offsetWidth × offsetHeight), pas à sa boîte arrondie : le cadre de l'appareil
// est placé à une fraction de pixel, et Playwright arrondirait alors la capture d'un pixel de trop.
async function capturerElement(page, element) {
  const { largeur, hauteur } = await element.evaluate((e) => ({
    largeur: e.offsetWidth,
    hauteur: e.offsetHeight,
  }));
  const boite = await element.boundingBox();
  const [defilementX, defilementY] = await page.evaluate(() => [scrollX, scrollY]);
  return page.screenshot({
    clip: {
      x: Math.round(boite.x + defilementX),
      y: Math.round(boite.y + defilementY),
      width: largeur,
      height: hauteur,
    },
    fullPage: true,
    animations: "disabled",
    caret: "hide",
    scale: "css",
  });
}

async function capturer(navigateur) {
  const hotesBloques = new Set();
  const { page, erreurs } = await ouvrirPage(navigateur, hotesBloques);
  const ecrans = await listerEcrans(page);
  const sortie = aVerifier ? mkdtempSync(join(tmpdir(), "reference-")) : DOSSIER_REFERENCES;
  mkdirSync(sortie, { recursive: true });

  const resultats = [];
  for (const ecran of ecrans) {
    const element = await preparerEcran(page, ecran, true);
    const octets = await capturerElement(page, element);
    const { largeur, hauteur } = dimensionsPng(octets);
    if (ecran.appareil === "phone" && (largeur !== 402 || hauteur !== 874)) {
      throw new Error(
        `« ${ecran.id} » : un téléphone doit faire 402 × 874, obtenu ${largeur} × ${hauteur}`,
      );
    }
    if (!aVerifier) writeFileSync(join(sortie, `${ecran.id}.png`), octets);
    resultats.push({
      id: ecran.id,
      appareil: ecran.appareil,
      largeur,
      hauteur,
      octets: octets.length,
      sha256: empreinte(octets),
    });
    process.stdout.write(
      `  ${ecran.id.padEnd(22)} ${ecran.appareil.padEnd(8)} ${largeur} × ${hauteur}\n`,
    );
  }
  if (erreurs.length > 0)
    throw new Error(`Erreurs dans la page de la planche :\n${erreurs.join("\n")}`);
  console.log(
    `Requêtes refusées (réseau coupé) : ${hotesBloques.size === 0 ? "aucune" : [...hotesBloques].join(", ")}`,
  );
  return resultats;
}

function lireManifeste() {
  return JSON.parse(readFileSync(MANIFESTE, "utf8"));
}

async function auditerContraste(navigateur) {
  const { page } = await ouvrirPage(navigateur, new Set());
  const ecrans = await listerEcrans(page);
  const mesurer = (element) =>
    element.evaluate((racine) => {
      const lire = (texte) => {
        const m = /^rgba?\(([^)]+)\)$/.exec(texte);
        if (!m) return null;
        const v = m[1]
          .split(/[,\s/]+/)
          .filter(Boolean)
          .map(Number);
        return { rgb: v.slice(0, 3), alpha: v.length > 3 ? v[3] : 1 };
      };
      const sortie = [];
      for (const el of [racine, ...racine.querySelectorAll("*")]) {
        const aDuTexte = [...el.childNodes].some(
          (n) => n.nodeType === 3 && n.textContent.trim() !== "",
        );
        if (!aDuTexte) continue;
        const style = getComputedStyle(el);
        const boite = el.getBoundingClientRect();
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          boite.width <= 1 || // texte réservé aux lecteurs d'écran (1 px sur 1 px) : invisible à l'œil
          boite.height <= 1
        )
          continue;
        let opacite = 1;
        const couches = [];
        let indetermine = false;
        for (let n = el; n; n = n.parentElement) {
          const s = getComputedStyle(n);
          opacite *= Number(s.opacity);
          if (s.backgroundImage !== "none") {
            indetermine = true;
            break;
          }
          const fond = lire(s.backgroundColor);
          if (fond && fond.alpha > 0) {
            couches.push(fond);
            if (fond.alpha >= 1) break;
          }
        }
        // Un texte (ou un parent) entièrement transparent n'est pas affiché : il ne compte pas
        if (opacite < 0.05) continue;
        const fg = lire(style.color);
        if (!fg) continue;
        sortie.push({
          texte: el.textContent.trim().replace(/\s+/g, " ").slice(0, 36),
          fg,
          couches,
          opacite,
          indetermine,
          taille: Number.parseFloat(style.fontSize),
          graisse: Number(style.fontWeight),
        });
      }
      return sortie;
    });

  const evaluer = (mesures) => {
    const echecs = [];
    let comptes = 0;
    for (const m of mesures) {
      if (m.indetermine) continue;
      let fond = [255, 255, 255];
      for (const couche of [...m.couches].reverse())
        fond = melanger(couche.rgb, couche.alpha, fond);
      const texte = melanger(m.fg.rgb, m.fg.alpha * m.opacite, fond);
      const ratio = rapportContraste(texte, fond);
      comptes += 1;
      if (ratio < seuilAA(m.taille, m.graisse)) {
        echecs.push({
          texte: m.texte,
          ratio: Math.round(ratio * 100) / 100,
          taille: m.taille,
          graisse: m.graisse,
          seuil: seuilAA(m.taille, m.graisse),
        });
      }
    }
    return { comptes, echecs };
  };

  const lignes = [];
  const detail = {};
  for (const ecran of ecrans) {
    // Avant le correctif : la planche telle quelle
    const avantEl = await preparerEcran(page, ecran, false);
    const avant = evaluer(await mesurer(avantEl));
    // Après : même page, avec le correctif de la charte
    await page.addStyleTag({ content: cssCorrectif });
    await page.evaluate(() => document.fonts.ready);
    const apres = evaluer(await mesurer(page.locator(ELEMENT[ecran.appareil]).first()));
    const cles = (r) => new Set(r.echecs.map((e) => e.texte));
    const nouveaux = apres.echecs.filter((e) => !cles(avant).has(e.texte));
    lignes.push({
      id: ecran.id,
      textes: apres.comptes,
      avant: avant.echecs.length,
      apres: apres.echecs.length,
      nouveaux: nouveaux.length,
    });
    detail[ecran.id] = { avant: avant.echecs, apres: apres.echecs, nouveaux };
  }
  console.log(
    "\n| Écran | Textes mesurés | Sous le seuil AA avant | après | Nouveaux échecs |\n| --- | --- | --- | --- | --- |",
  );
  for (const l of lignes)
    console.log(`| ${l.id} | ${l.textes} | ${l.avant} | ${l.apres} | ${l.nouveaux} |`);
  const total = (cle) => lignes.reduce((s, l) => s + l[cle], 0);
  console.log(
    `| **Total** | ${total("textes")} | ${total("avant")} | ${total("apres")} | ${total("nouveaux")} |`,
  );
  mkdirSync(join(RACINE, "tmp"), { recursive: true });
  writeFileSync(join(RACINE, "tmp/contraste-planche.json"), JSON.stringify(detail, null, 2));
  console.log("\nDétail : tmp/contraste-planche.json");
}

const navigateur = await chromium.launch({
  args: ["--hide-scrollbars", "--font-render-hinting=none"],
});
try {
  if (aContraste) {
    await auditerContraste(navigateur);
  } else {
    console.log(aVerifier ? "Vérification des références :" : "Captures de la planche :");
    const resultats = await capturer(navigateur);
    if (aVerifier) {
      const attendu = new Map(lireManifeste().ecrans.map((e) => [e.id, e]));
      const differences = resultats
        .filter((r) => attendu.get(r.id)?.sha256 !== r.sha256)
        .map((r) => r.id);
      if (differences.length > 0) {
        console.error(
          `\nÉCHEC : ${differences.length} référence(s) diffèrent du manifeste : ${differences.join(", ")}`,
        );
        process.exitCode = 1;
      } else {
        console.log(`\nOK : ${resultats.length} références identiques au manifeste.`);
      }
    } else if (!filtre) {
      const manifeste = {
        planche: "docs/design/planche-interne-v1.6.html",
        playwright: JSON.parse(
          readFileSync(join(RACINE, "node_modules/@playwright/test/package.json"), "utf8"),
        ).version,
        chromium: navigateur.version(),
        correctif: CORRECTIF,
        ecrans: resultats,
      };
      writeFileSync(MANIFESTE, `${JSON.stringify(manifeste, null, 2)}\n`);
      console.log(
        `\n${resultats.length} références écrites dans docs/design/reference/ (manifeste.json inclus).`,
      );
    }
  }
} finally {
  await navigateur.close();
}
