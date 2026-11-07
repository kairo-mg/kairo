// Vérification à 360 px d'un écran téléphone, sans référence : aucun débordement horizontal, aucun bouton coupé.
// 360 px est la largeur de nombreux téléphones Android ; la planche est dessinée à 402 px, donc rien ne garantit
// qu'un écran qui tient à 402 px tienne à 360 px.
//
// mesurerDansLaPage() s'exécute DANS la page (elle ne peut rien importer : elle est envoyée telle quelle au navigateur).
// juger() est pure : elle transforme les mesures en liste de problèmes, et se teste sans navigateur.

export function mesurerDansLaPage() {
  const largeurFenetre = document.documentElement.clientWidth;
  const racine = document.documentElement;
  const interactifs = document.querySelectorAll(
    "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [tabindex]:not([tabindex='-1'])",
  );
  const elements = [];
  for (const el of interactifs) {
    const style = getComputedStyle(el);
    const boite = el.getBoundingClientRect();
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      boite.width === 0 ||
      boite.height === 0
    )
      continue;

    // Coupé par un conteneur qui cache ce qui dépasse (overflow hidden, clip) ?
    let coupeParConteneur = false;
    for (
      let parent = el.parentElement;
      parent && parent !== document.body;
      parent = parent.parentElement
    ) {
      const s = getComputedStyle(parent);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      if (s.overflowX === "auto" || s.overflowX === "scroll") continue; // il défile : rien n'est perdu
      const p = parent.getBoundingClientRect();
      if (boite.right > p.right + 0.5 || boite.left < p.left - 0.5) {
        coupeParConteneur = true;
        break;
      }
    }

    // Le texte du bouton est-il tronqué (overflow caché et texte plus large que la boîte) ?
    const texteCoupe =
      el.scrollWidth > el.clientWidth + 1 && ["hidden", "clip"].includes(style.overflowX);

    elements.push({
      nom: (el.getAttribute("aria-label") || el.textContent || el.tagName)
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 40),
      balise: el.tagName.toLowerCase(),
      gauche: Math.round(boite.left * 10) / 10,
      droite: Math.round(boite.right * 10) / 10,
      coupeParConteneur,
      texteCoupe,
    });
  }
  return {
    largeurFenetre,
    largeurDefilement: Math.max(racine.scrollWidth, document.body ? document.body.scrollWidth : 0),
    elements,
  };
}

export function juger(mesures, largeurAttendue = 360) {
  const problemes = [];
  if (mesures.largeurFenetre !== largeurAttendue) {
    problemes.push(
      `La fenêtre fait ${mesures.largeurFenetre} px au lieu de ${largeurAttendue} px : la mesure est fausse`,
    );
  }
  if (mesures.largeurDefilement > mesures.largeurFenetre + 1) {
    problemes.push(
      `Débordement horizontal : la page fait ${mesures.largeurDefilement} px de large pour une fenêtre de ${mesures.largeurFenetre} px`,
    );
  }
  for (const e of mesures.elements) {
    if (e.droite > mesures.largeurFenetre + 0.5 || e.gauche < -0.5) {
      problemes.push(
        `« ${e.nom} » (${e.balise}) sort de l'écran : de ${e.gauche} à ${e.droite} px`,
      );
    } else if (e.coupeParConteneur) {
      problemes.push(`« ${e.nom} » (${e.balise}) est coupé par son conteneur`);
    }
    if (e.texteCoupe) {
      problemes.push(`Le texte de « ${e.nom} » (${e.balise}) est tronqué`);
    }
  }
  return problemes;
}
